/**
 * A new app against the real base: downloads the base and Go, merges, builds, and asks the
 * language server where a name of the base is defined. It needs the network and takes minutes.
 * BASE_VERSION picks the base release.
 */
import { access, cp, mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import Ajv, { type ValidateFunction } from 'ajv';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { findApp } from '../../src/app/application';
import { writeApp } from '../../src/app/template';
import { asText, missingByFile } from '../../src/base/texts';
import { addTexts } from '../../src/base/translations';
import { compile } from '../../src/build/compile';
import { AppError } from '../../src/base/problems';
import { readCatalog } from '../../src/base/catalog';
import { schemaName } from '../../src/base/schemas';
import { actionNames, buttonNames, pageLayout, tableFields } from '../../src/base/pagefields';
import { BaseWorkspace } from '../../src/base/workspace';
import { goEnvironment, GoToolchains, type GoToolchain } from '../../src/go/toolchain';
import { run } from '../../src/runner';
import { expand, missingImports, SNIPPETS, type Snippet } from '../../src/snippets/snippets';
import { acceptsNames, atLeast, REPORTS_FROM, TEXT_CHECK_FROM } from '../../src/version';
import { TESTED_BASE_VERSION } from './version';

const version = process.env.BASE_VERSION ?? TESTED_BASE_VERSION;

const FIELDS = `extends_table: 18
fields:
  - name: lp_points
    no: 50000
    type: int
    db_name: lp_points
    caption: Points
`;

const LOGIC = `package loyalty

import gtables "github.com/hansjlachmann/goeasyerp/backend/generated/tables"

// Register registers the app's business logic.
func Register() {
	gtables.RegisterCustomerLogic(customerLogic{})
}

type customerLogic struct{}

func (customerLogic) OnModify(rec *gtables.Customer) error {
	rec.Lp_points++
	return nil
}
`;

const PACKAGE_CHECK = `package main

import (
	"os"

	"github.com/hansjlachmann/goeasyerp/backend/foundation/apps"
)

func main() {
	data, err := os.ReadFile(os.Args[1])
	if err == nil {
		_, err = apps.ReadPackage(data)
	}
	if err != nil {
		panic(err)
	}
}
`;

/** What the snippets' comments tell to call in Register. */
const REGISTERED: Partial<Record<string, string>> = {
  'ge-report': 'registerCustomerList',
  'ge-routine': 'registerUpdateCustomers',
  'ge-pagetriggers': 'registerCustomerCardTriggers',
};

const PRINTS = `package snippets

import (
	"testing"

	"github.com/hansjlachmann/goeasyerp/backend/apptest"
	"github.com/hansjlachmann/goeasyerp/backend/business-logic/reports"
	gtables "github.com/hansjlachmann/goeasyerp/backend/generated/tables"
)

func TestSnippets(t *testing.T) {
	c := apptest.New(t, apptest.App("APP_ID", Register))
	cust := gtables.NewCustomer(c)
	cust.No = "C1"
	cust.Name = "First Customer"
	err := cust.InsertOrError(true)
	if err != nil {
		t.Fatal(err)
	}
	paper, err := c.PrintReport(customerListID, reports.RunOptions{})
	if err != nil {
		t.Fatal(err)
	}
	for _, want := range []string{"C1", "First Customer"} {
		if !paper.Printed(want) {
			t.Errorf("%q is not printed", want)
		}
	}
	for _, text := range paper.Cut() {
		t.Error(text)
	}
	_, err = c.RunRoutine(50000, nil)
	if err != nil {
		t.Fatal(err)
	}
	_, err = c.OnAfterGetRecord(21, cust)
	if err != nil {
		t.Fatal(err)
	}
}
`;

describe(`a new app on base ${version}`, () => {
  let temporary: string;
  let root: string;
  let workspace: BaseWorkspace;
  let toolchain: GoToolchain;
  const options = { onOutput: (text: string) => process.stdout.write(text) };

  const go = async (args: string[], cwd = root, work = '') => {
    const env = goEnvironment(toolchain, process.env, { GOWORK: work });
    const result = await run(join(toolchain.goroot, 'bin/go'), args, {
      cwd,
      env,
    });
    expect(result.code, result.stderr).toBe(0);
    return result.stdout;
  };

  /** The generated file of a base table; newer bases have a package for each table. */
  const generated = async (table: string) => {
    const folder = join(root, '.goeasyerp/work/backend/generated/tables');
    const split = await access(join(folder, 'internal')).then(
      () => true,
      () => false,
    );
    return {
      split,
      folder,
      file: join(folder, split ? `internal/${table}` : '', `${table}_gen.go`),
    };
  };

  beforeAll(async () => {
    temporary = await mkdtemp(join(tmpdir(), 'goeasyerp-base-'));
    root = join(temporary, 'loyalty');
    await writeApp(root, {
      name: 'Loyalty',
      publisher: 'Tests',
      contact: 'https://example.com',
      prefix: 'lp',
      baseVersion: version,
      series: { from: 50000, to: 50099 },
    });
    const toolchains = new GoToolchains(join(temporary, 'go'), run);
    workspace = new BaseWorkspace({ root, folder: '.' }, toolchains, run);
  });

  afterAll(async () => {
    // Go's module cache is outside; the downloaded toolchain may hold read-only files.
    await rm(temporary, { recursive: true, force: true });
  });

  it('merges an empty app', async () => {
    const result = await workspace.sync(version, options);
    toolchain = result.toolchain;
    expect(result.changed).toBe(true);
    await go(['build', './...']);
  });

  it('lists the base tables and pages by name', async () => {
    expect(await workspace.source()).toBe(join(root, '.goeasyerp/base', version));
    const tables = await readCatalog((await workspace.source())!, 'table');
    expect(tables.length).toBeGreaterThan(100);
    expect(tables).toContainEqual(expect.objectContaining({ id: 18, name: 'Customer' }));
    const pages = await readCatalog((await workspace.source())!, 'page');
    expect(pages).toContainEqual(expect.objectContaining({ id: 21, name: 'Customer Card' }));
    // the fields of a table and the sources of a page
    const table = tables.find((entry) => entry.id === 18)!;
    expect(tableFields(await readFile(table.file!, 'utf8'))).toContainEqual(
      expect.objectContaining({ name: 'credit_limit_lcy' }),
    );
    const card = pageLayout(await readFile(pages.find((entry) => entry.id === 21)!.file!, 'utf8'));
    expect(card.sourceTable).toBe('Customer');
    expect(card.sections.map((section) => section.name)).toContain('Communication');
    expect(actionNames(card.actions, ['Customer'])).toContain('Ledger Entries');
    expect(buttonNames(card.actions)).toContain('Customer');
    expect(card.sections.find((section) => section.name === 'General')?.sources).toContain(
      'credit_limit_lcy',
    );
  });

  it("knows the app's own fields on base tables", async () => {
    await writeFile(join(root, 'tables/18-customer.extend.yaml'), FIELDS);
    await writeFile(join(root, 'register.go'), LOGIC);
    expect((await workspace.sync(version, options)).changed).toBe(false);
    await go(['build', './...']);
    await go(['vet', './...']);
  });

  it('resolves a name of the base for the language server', async () => {
    const lines = LOGIC.split('\n');
    const line = lines.findIndex((text) => text.includes('RegisterCustomerLogic'));
    const column = lines[line].indexOf('RegisterCustomerLogic') + 1; // a tab counts 1
    // the newest language server that builds with the base's Go
    const output = await go([
      'run',
      'golang.org/x/tools/gopls@v0.23.0',
      'definition',
      `register.go:${line + 1}:${column}`,
    ]);
    // the name is in the package apps import: with a package for each table, in its front
    const customer = await generated('customer');
    expect(relative(root, output.split(':')[0])).toBe(
      relative(root, customer.split ? join(customer.folder, 'tables_gen.go') : customer.file),
    );
  });

  it("places the app's errors in its files, and keeps the last good merge", async () => {
    const file = join(root, 'tables/18-customer.extend.yaml');
    await writeFile(file, FIELDS.replace('no: 50000', 'no: 5'));
    const error = await workspace.sync(version, options).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(AppError);
    expect((error as AppError).problems[0]).toMatchObject({ file });
    await go(['build', './...']);
  });

  it('forgets what the app no longer has', async () => {
    await rm(join(root, 'tables/18-customer.extend.yaml'));
    await writeFile(
      join(root, 'custom/tables/50000-lp-tier.yaml'),
      `table:
  id: 50000
  name: "LP_Tier"
  fields:
    - name: code
      no: 50000
      type: types.Code
      length: 10
      primary_key: true
  keys:
    - name: Primary
      fields: [code]
      clustered: true
`,
    );
    await writeFile(
      join(root, 'register.go'),
      'package loyalty\n\n// Register does nothing.\nfunc Register() {}\n',
    );
    await workspace.sync(version, options);
    await go(['build', './...']);
    await rm(join(root, 'custom/tables/50000-lp-tier.yaml'));
    await workspace.sync(version, options);
    await go(['build', './...']);
    const customer = await generated('customer');
    expect(await readFile(customer.file, 'utf8')).not.toContain('Lp_points');
    if (customer.split) {
      await expect(access(join(customer.folder, 'internal/lptier'))).rejects.toThrow();
    }
  });

  describe('compiling', () => {
    const lines: string[] = [];
    const compileApp = () =>
      compile(workspace, version, run, { write: (text) => lines.push(text) });
    beforeEach(() => (lines.length = 0));

    it('writes a package the server accepts', async () => {
      const result = await compileApp();
      expect(result.findings).toEqual([]);
      expect(result.package, lines.join('\n')).toBeDefined();

      // the server's own reader of uploaded packages
      const check = join(workspace.work, 'cmd/zz-package-check');
      await mkdir(check, { recursive: true });
      await writeFile(join(check, 'main.go'), PACKAGE_CHECK);
      await go(['run', './cmd/zz-package-check', result.package!], workspace.work, 'off');
      await rm(check, { recursive: true });
    });

    it('reports what the audit refuses, on its line', async () => {
      await writeFile(
        join(root, 'register.go'),
        'package loyalty\n\nimport "os"\n\n// Register reads the environment.\nfunc Register() { _ = os.Args }\n',
      );
      const result = await compileApp();
      expect(result.package).toBeUndefined();
      expect(result.findings).toContainEqual(
        expect.objectContaining({
          file: join(root, 'register.go'),
          line: 3,
          excepted: false,
        }),
      );
    });

    it("reports Go's errors with their place", async () => {
      await writeFile(
        join(root, 'register.go'),
        'package loyalty\n\n// Register does not compile.\nfunc Register() { missing() }\n',
      );
      expect((await compileApp()).package).toBeUndefined();
      expect(lines.join('\n')).toMatch(/^register\.go:4:19: undefined: missing$/m);
    });

    it("reports go vet's findings", async () => {
      await writeFile(
        join(root, 'register.go'),
        'package loyalty\n\nimport "fmt"\n\n// Register prints wrongly.\nfunc Register() { fmt.Printf("%d", "x") }\n',
      );
      expect((await compileApp()).package).toBeUndefined();
      expect(lines.join('\n')).toMatch(/register\.go:6:\d+: .*Printf/);
    });
  });

  it('compiles every snippet with its proposals', async () => {
    const app = join(temporary, 'snippets');
    await writeApp(app, {
      name: 'Snippets',
      publisher: 'Tests',
      contact: 'https://example.com',
      prefix: 'sn',
      baseVersion: version,
      series: { from: 50000, to: 50099 },
    });
    const names = acceptsNames(version);
    const context = {
      prefix: 'sn',
      table: 50000,
      page: 50000,
      field: 50000,
      report: 50000,
      layout: 50000,
      routine: 50000,
      names,
    };
    const fits = ({ from }: Snippet) => from === undefined || atLeast(version, from);
    const reports = atLeast(version, REPORTS_FROM);
    const text = (name: string, change: Partial<typeof context> = {}) =>
      expand(SNIPPETS.find((s) => s.name === name)!.body({ ...context, ...change }));
    const put = (path: string, content: string) => writeFile(join(app, path), content);

    await put('custom/tables/50000-sn-group.yaml', text('ge-table'));
    // The table extension's fields are those the page extension shows.
    await put('tables/18-customer.extend.yaml', text('ge-tableext', { field: 50010 }));
    await put(
      'tables/18-customer-status.extend.yaml',
      text('ge-tableext', { field: 50011 }).replaceAll('sn_points', 'sn_status'),
    );
    await put('tables/18-customer-text.extend.yaml', text('ge-tableext-text', { field: 50012 }));
    // The other choice of type.
    await put(
      'tables/18-customer-code.extend.yaml',
      text('ge-tableext-text', { field: 50013 })
        .replace('types.Text', 'types.Code')
        .replaceAll('sn_description', 'sn_code'),
    );
    await put('pages/21-customer-card-field.extend.yaml', text('ge-pagefield'));
    await put('custom/pages/50000-sn-groups.yaml', text('ge-list'));
    await put('custom/pages/50001-sn-group-card.yaml', text('ge-card', { page: 50001 }));
    await put('pages/21-customer-card.extend.yaml', text('ge-pageext'));
    await put('menus/admin.extend.yaml', text('ge-menu'));
    if (reports) {
      await put('custom/reports/50000-customer-list.yaml', text('ge-reportlayout'));
    }
    for (const language of ['en-US', 'nb-NO', 'da-DK']) {
      await put(`translations/${language}/tables.yaml`, text('ge-texts'));
    }

    const goSnippets = SNIPPETS.filter(
      (snippet) => snippet.where === 'go' && snippet.name !== 'ge-import' && fits(snippet),
    );
    let code = 'package snippets\n';
    for (const snippet of goSnippets) {
      const imports = missingImports(code, snippet.imports ?? []);
      if (imports) {
        const rows = code.split('\n');
        rows.splice(imports.line, 0, imports.text);
        code = rows.join('\n');
      }
      code += `\n${text(snippet.name)}`;
    }
    code = code.replace(
      'func Register() {\n\t\n}',
      `func Register() {
	gtables.RegisterCustomerLogic(customerLogic{})
	registerReset()
	salesposting.OnAfterPost.Subscribe(afterSalesPost)
${goSnippets
  .flatMap(({ name }) => REGISTERED[name] ?? [])
  .map((call) => `\t${call}()\n`)
  .join('')}}`,
    );
    await put('register.go', code);

    const lines: string[] = [];
    const toolchains = new GoToolchains(join(temporary, 'go'), run);
    const own = new BaseWorkspace({ root: app, folder: '.' }, toolchains, run);
    const result = await compile(own, version, run, {
      write: (line) => lines.push(line),
    });
    expect(result.package, lines.join('\n')).toBeDefined();

    // The base lists the texts the app lacks, and none once they are added.
    if (atLeast(version, TEXT_CHECK_FROM)) {
      expect(result.missingTexts.length, lines.join('\n')).toBeGreaterThan(0);
      for (const [file, texts] of missingByFile(result.missingTexts)) {
        const content = await readFile(join(app, file), 'utf8').catch(() => '');
        await put(file, addTexts(content, texts.map(asText)));
      }
      expect((await own.checkTexts(version))!.missing).toEqual([]);
    }

    // The snippets' report prints, and their routine and page triggers run.
    if (reports) {
      const id = /id: (\S+)/.exec(await readFile(join(app, 'application.yaml'), 'utf8'))![1];
      await put('snippets_test.go', PRINTS.replace('APP_ID', id));
      await own.sync(version);
      await go(['test', './...'], app);
    }

    // The files, as the snippets and the new app write them, pass the base's own schemas
    // (releases from 0.1.195 have them).
    const folder = join(root, '.goeasyerp/base', version, 'backend/schemas');
    const schemas = await readdir(folder).catch(() => [] as string[]);
    if (schemas.length > 0) {
      const ajv = new Ajv({ strict: false, allErrors: true });
      const checked: string[] = [];
      const validators: Record<string, ValidateFunction> = {};
      for (const file of await readdir(app, { recursive: true })) {
        const path = file.replaceAll('\\', '/');
        const name = path.startsWith('.goeasyerp/') ? undefined : schemaName(path);
        if (!name) {
          continue;
        }
        validators[name] ??= ajv.compile(
          JSON.parse(await readFile(join(folder, `${name}.schema.json`), 'utf8')) as object,
        );
        const validate = validators[name];
        const data = parse(await readFile(join(app, file), 'utf8')) as unknown;
        expect(validate(data), `${path}: ${ajv.errorsText(validate.errors)}`).toBe(true);
        checked.push(path);
      }
      expect(checked).toContain('tables/18-customer.extend.yaml');
      expect(checked).toContain('custom/pages/50000-sn-groups.yaml');
      expect(checked).toContain('translations/en-US/tables.yaml');
    }
  });

  it("merges the base's test app in an extensions folder", async () => {
    const repository = join(temporary, 'repository');
    const sample = join(root, '.goeasyerp/base', version, 'testdata/apps/loyalty-points');
    await cp(sample, join(repository, 'extensions'), { recursive: true });
    const app = await findApp(repository);
    expect(app).toEqual({ root: repository, folder: 'extensions' });

    const toolchains = new GoToolchains(join(temporary, 'go'), run);
    await new BaseWorkspace(app!, toolchains, run).sync(version, options);

    await go(['build', './...'], join(repository, 'extensions'));
    await go(['test', './...'], join(repository, 'extensions'));
    const work = join(repository, '.goeasyerp/work');
    await access(join(work, 'translations/nb-NO/lp-tables.yaml'));
    await access(join(work, 'backend/installedapps/apps_gen.go'));
  });
});
