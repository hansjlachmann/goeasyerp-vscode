import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import {
  nextFree,
  readIdentity,
  unpairedReports,
  usedFieldNumbers,
  usedObjectNumbers,
} from '../../src/app/numbers';
import {
  expand,
  FIELD_TYPES,
  missingImports,
  PACKAGES,
  SNIPPETS,
  snippetsFor,
} from '../../src/snippets/snippets';
import { statusText } from '../../src/status';

const context = {
  prefix: 'lp',
  table: 50001,
  page: 50002,
  field: 50010,
  report: 50020,
  layout: 50021,
  routine: 50030,
  names: false,
};

describe('free numbers', () => {
  let root: string;
  beforeEach(async () => (root = await mkdtemp(join(tmpdir(), 'goeasyerp-numbers-'))));
  afterEach(() => rm(root, { recursive: true, force: true }));
  const put = async (path: string, content: string) => {
    await mkdir(dirname(join(root, path)), { recursive: true });
    await writeFile(join(root, path), content);
  };
  const series = [{ from: 50000, to: 50004 }];

  it('follow the highest one used, then fill gaps', () => {
    expect(nextFree(series, [])).toBe(50000);
    expect(nextFree(series, [50000, 50002])).toBe(50003);
    expect(nextFree(series, [50000, 50004])).toBe(50001);
    expect(nextFree(series, [50000, 50001, 50002, 50003, 50004])).toBeUndefined();
    expect(nextFree([{ from: 60000, to: 60001 }, ...series], [50004])).toBe(60000);
    expect(nextFree(series, [5, 99999])).toBe(50000);
  });

  it("come from the app's series", () => {
    const manifest = `application:
  prefix: lp
  number_series:
    objects: [{from: 50000, to: 50099}]
    fields: [{from: 51000, to: 51099}, {from: x}]
`;
    expect(readIdentity(manifest)).toEqual({
      prefix: 'lp',
      objects: [{ from: 50000, to: 50099 }],
      fields: [{ from: 51000, to: 51099 }],
    });
  });

  it('count the fields of tables and extensions, not comments', async () => {
    await put('tables/18-x.extend.yaml', 'fields:\n  - {name: a, no: 50000}\n  # no: 50009\n');
    await put(
      'custom/tables/t.yaml',
      'table:\n  id: 50000\n  fields:\n    - name: b\n      no: 50001 # x\n',
    );
    await put('translations/en-US/x.yaml', 'no: 50050\n');
    expect((await usedFieldNumbers(root)).sort()).toEqual([50000, 50001]);
  });

  it('count each type of object apart', async () => {
    await put('custom/tables/t.yaml', 'table:\n  id: 50003\n');
    await put('custom/pages/p.yaml', 'page:\n  id: 50007\n');
    await put('reports.go', 'package a\n\n// 50099 in a comment\nconst reportNo = 50004\n');
    await put('menus/m.extend.yaml', 'items:\n  - run_object: "report:50005"\n');
    expect(await usedObjectNumbers(root, 'table')).toEqual([50003]);
    expect(await usedObjectNumbers(root, 'page')).toEqual([50007]);
    expect(await usedObjectNumbers(root, 'report')).toEqual([50004, 50005]);
  });

  it('pair the code of a report with its layout', async () => {
    expect(await unpairedReports(root)).toEqual({});
    await put(
      'a.go',
      'package a\n\nconst listID = 50004\n\nfunc f() {\n\treports.Register(listID, "a", nil)\n\treports.Register(50003, "b", nil)\n\t// reports.Register(50009, "c", nil)\n}\n',
    );
    expect(await unpairedReports(root)).toEqual({ withoutLayout: 50004 });
    await put('custom/reports/50004-list.yaml', 'report:\n  id: 50004\n');
    await put('custom/reports/50006-other.yaml', 'report:\n  id: 50006\n');
    expect(await unpairedReports(root)).toEqual({ withoutLayout: 50003, withoutCode: 50006 });
    expect(await usedObjectNumbers(root, 'report')).toContain(50006);
    expect(await usedObjectNumbers(root, 'codeunit')).not.toContain(50006);
  });

  it('take unsaved text from the editor', async () => {
    await put('tables/a.extend.yaml', 'no: 50000\n');
    const read = () => Promise.resolve('no: 50042\n');
    expect(await usedFieldNumbers(root, read)).toEqual([50042]);
  });
});

describe('snippets', () => {
  it('fit the folder of the file', () => {
    const names = (path: string, version = '0.1.233') =>
      snippetsFor(path, version).map((snippet) => snippet.name);
    expect(names('custom/reports/50000-x.yaml')).toEqual(['ge-reportlayout']);
    expect(names('tables/18-x.extend.yaml')).toEqual(['ge-tableext', 'ge-tableext-text']);
    expect(names('pages/21-x.extend.yaml')).toEqual(['ge-pageext', 'ge-pagefield']);
    expect(names('custom/pages/p.yaml')).toEqual(['ge-list', 'ge-card']);
    expect(names('register.go')).toContain('ge-tablelogic');
    expect(names('application.yaml')).toEqual([]);
    expect(names('.goeasyerp/work/x.go')).toEqual([]);
  });

  it('are offered only for a base that has what they write', () => {
    const names = (version: string | undefined) =>
      snippetsFor('register.go', version).map((snippet) => snippet.name);
    for (const version of ['0.1.231', undefined]) {
      expect(names(version)).toContain('ge-function');
      expect(names(version)).not.toContain('ge-routine');
    }
    expect(names('0.1.232')).toContain('ge-routine');
    expect(names('0.1.232')).not.toContain('ge-report');
    expect(names('0.1.233')).toEqual(
      expect.arrayContaining(['ge-report', 'ge-pagetriggers', 'ge-routine']),
    );
    expect(snippetsFor('custom/reports/50000-x.yaml', '0.1.232')).toEqual([]);
  });

  it('give valid YAML with the prefix and numbers', () => {
    for (const snippet of SNIPPETS.filter((s) => s.where !== 'go')) {
      const text = expand(snippet.body(context));
      expect(text, snippet.name).not.toContain('$');
      expect(() => parse(text) as unknown, snippet.name).not.toThrow();
    }
    const table = parse(expand(SNIPPETS[0].body(context))) as { table: object };
    expect(table.table).toMatchObject({ id: 50001, name: 'LP_Group' });
  });

  it('name what they extend only for a base that reads names', () => {
    const first = (name: string, names: boolean) =>
      expand(SNIPPETS.find((s) => s.name === name)!.body({ ...context, names })).split('\n')[0];
    for (const name of ['ge-tableext', 'ge-tableext-text']) {
      expect(first(name, false)).toBe('extends_table: 18');
      expect(first(name, true)).toBe('extends_table: Customer');
    }
    for (const name of ['ge-pageext', 'ge-pagefield']) {
      expect(first(name, false)).toBe('extends: 21');
      expect(first(name, true)).toBe('extends: Customer Card');
    }
    for (const snippet of SNIPPETS.filter((s) => s.where !== 'go')) {
      expect(
        () => parse(expand(snippet.body({ ...context, names: true }))) as unknown,
      ).not.toThrow();
    }
  });

  it('import the packages of the base, with their names', () => {
    const body = SNIPPETS.find((s) => s.name === 'ge-import')!.body(context);
    expect(expand(body)).toBe(
      'import gtables "github.com/hansjlachmann/goeasyerp/backend/generated/tables"\n',
    );
    expect(PACKAGES).toContain(
      'fcodeunits "github.com/hansjlachmann/goeasyerp/backend/foundation/codeunits"',
    );
    expect(PACKAGES).toContain(
      '"github.com/hansjlachmann/goeasyerp/backend/business-logic/codeunits"',
    );
    // every package of the snippets' own imports can be chosen
    for (const snippet of SNIPPETS) {
      for (const spec of snippet.imports ?? []) {
        expect(PACKAGES).toContain(spec);
      }
    }
    expect(PACKAGES.join()).not.toMatch(/[|$}]/);
  });

  it('fill repeated and chosen placeholders', () => {
    expect(expand('${1:a} $1 ${1} ${2|x,y|} $0')).toBe('a a a x ');
  });

  it('add the imports a Go file lacks', () => {
    const source = '// Doc\npackage a\n\nimport "fmt"\n';
    expect(missingImports(source, ['"fmt"', 'x "example.com/x"'])).toEqual({
      line: 2,
      text: '\nimport x "example.com/x"\n',
    });
    expect(missingImports(source, ['"fmt"'])).toBeUndefined();
  });
});

describe('the status bar', () => {
  it("shows the server's state", () => {
    const text = (state: Parameters<typeof statusText>[1]) =>
      statusText('http://localhost:8080', state);
    expect(text({ kind: 'offline' })).toContain('localhost:8080: offline');
    expect(text({ kind: 'running', build: 3 })).toContain('running build 3');
    expect(text({ kind: 'building', step: 'compile' })).toContain('Building… compile');
  });
});

describe('the field types of ge-tableext', () => {
  it('are all offered', () => {
    const body = SNIPPETS.find((s) => s.name === 'ge-tableext')!.body(context);
    expect(body).toContain(`|${FIELD_TYPES}|`);
    expect(FIELD_TYPES.split(',')).toHaveLength(14);
  });
});
