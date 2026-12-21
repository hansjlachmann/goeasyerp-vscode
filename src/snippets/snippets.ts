import { atLeast, REPORTS_FROM, ROUTINES_FROM } from '../version';

/** The values of the app a snippet is filled with. */
export interface Context {
  prefix: string;
  /** The next free numbers of the app's series. */
  table: number;
  page: number;
  field: number;
  /** The number of a report's Go code: that of a layout without code, else the next free one. */
  report: number;
  /** The number of a report's layout: that of its file's name, of code without a layout, … */
  layout: number;
  routine: number;
  /** Whether the base in use reads an extension's table or page by name. */
  names: boolean;
}

export interface Snippet {
  /** What the developer types. */
  name: string;
  description: string;
  /** Where it fits: a folder of the app for YAML, or Go files. */
  where:
    | 'custom/tables'
    | 'tables'
    | 'custom/pages'
    | 'pages'
    | 'custom/reports'
    | 'menus'
    | 'translations'
    | 'go';
  /** The first base release that has what it writes; left out: all the extension works with. */
  from?: string;
  /** In the editor's snippet syntax. */
  body: (context: Context) => string;
  /** Go packages the code uses, as import specifications. */
  imports?: string[];
}

const BASE = 'github.com/hansjlachmann/goeasyerp/backend';
const TABLES = `gtables "${BASE}/generated/tables"`;
/** The import of the records, as the snippets write it. */
export const GTABLES = TABLES;
const RESULT = `fcodeunits "${BASE}/foundation/codeunits"`;
const FUNCTIONS = `"${BASE}/foundation/functions"`;
const SALES = `"${BASE}/business-logic/salesposting"`;
const REPORTS = `"${BASE}/business-logic/reports"`;
const PAGES = `"${BASE}/business-logic/pages"`;
const ROUTINES = `"${BASE}/business-logic/codeunits"`;

/** The base's packages an app uses, under the names the base's own examples give them. */
export const PACKAGES = [
  TABLES,
  RESULT,
  FUNCTIONS,
  REPORTS,
  ROUTINES,
  PAGES,
  SALES,
  `"${BASE}/business-logic/purchposting"`,
  `"${BASE}/foundation/system"`,
  `"${BASE}/foundation/types"`,
  `"${BASE}/foundation/i18n"`,
  `"${BASE}/foundation/format"`,
];

const lines = (...text: string[]) => `${text.join('\n')}\n`;
const capitalized = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
/** Every type of the base's table schema; the text types also have a snippet with a length. */
export const FIELD_TYPES = [
  'int',
  'bool',
  'types.Decimal',
  'types.Date',
  'types.DateTime',
  'types.Code',
  'types.Text',
  'Option',
  'int64',
  'float64',
  'string',
  'time.Time',
  '[]byte',
  'RecordID',
].join();

export const SNIPPETS: Snippet[] = [
  {
    name: 'ge-table',
    description: "A table of the app's own",
    where: 'custom/tables',
    body: ({ prefix, table, field }) =>
      lines(
        'table:',
        `  id: ${table}`,
        `  name: "${prefix.toUpperCase()}_\${1:Group}"`,
        '  caption: "${2:Group}"',
        '  fields:',
        '    - name: code',
        `      no: ${field}`,
        '      type: types.Code',
        '      length: 10',
        '      primary_key: true',
        '    - name: description',
        `      no: ${field + 1}`,
        '      type: types.Text',
        '      length: 100',
        '  keys:',
        '    - name: Primary',
        '      fields: [code]',
        '      clustered: true$0',
      ),
  },
  {
    name: 'ge-tableext',
    description: 'Fields on a table of the base',
    where: 'tables',
    body: ({ prefix, field, names }) =>
      lines(
        `extends_table: \${1:${names ? 'Customer' : 18}}`,
        'fields:',
        `  - name: ${prefix}_\${2:points}`,
        `    no: ${field}`,
        `    type: \${3|${FIELD_TYPES}|}`,
        `    db_name: ${prefix}_\${2:points}`,
        '    caption: ${4:Points}$0',
      ),
  },
  {
    name: 'ge-tableext-text',
    description: 'A text or code field on a table of the base',
    where: 'tables',
    body: ({ prefix, field, names }) =>
      lines(
        `extends_table: \${1:${names ? 'Customer' : 18}}`,
        'fields:',
        `  - name: ${prefix}_\${2:description}`,
        `    no: ${field}`,
        '    type: ${3|types.Text,types.Code|}',
        `    db_name: ${prefix}_\${2:description}`,
        '    length: ${4:100}',
        '    caption: ${5:Description}$0',
      ),
  },
  {
    name: 'ge-list',
    description: 'A list page',
    where: 'custom/pages',
    body: ({ prefix, page }) =>
      lines(
        'page:',
        `  id: ${page}`,
        '  type: List',
        `  name: ${prefix.toUpperCase()} \${1:Groups}`,
        `  source_table: \${2:${prefix.toUpperCase()}_Group}`,
        '  caption: ${1:Groups}',
        '  editable: true',
        '  layout:',
        '    repeater:',
        '      fields:',
        '        - source: ${3:code}',
        '          width: 100',
        '        - source: ${4:description}',
        '          width: 250$0',
      ),
  },
  {
    name: 'ge-card',
    description: 'A card page',
    where: 'custom/pages',
    body: ({ prefix, page }) =>
      lines(
        'page:',
        `  id: ${page}`,
        '  type: Card',
        `  name: ${prefix.toUpperCase()} \${1:Group Card}`,
        `  source_table: \${2:${prefix.toUpperCase()}_Group}`,
        '  caption: ${1:Group Card}',
        '  editable: true',
        '  layout:',
        '    sections:',
        '      - name: General',
        '        caption: General',
        '        fields:',
        '          - source: ${3:code}',
        '          - source: ${4:description}$0',
      ),
  },
  {
    name: 'ge-pageext',
    description: 'Fields, a section and a button on a page of the base',
    where: 'pages',
    body: ({ prefix, names }) =>
      lines(
        `extends: \${1:${names ? 'Customer Card' : 21}}`,
        'layout:',
        '  sections:',
        '    - name: General',
        '      fields:',
        `        - source: ${prefix}_\${2:points}`,
        '          after: ${3:credit_limit_lcy}',
        '    - name: ${4:Extra}',
        '      caption: ${4:Extra}',
        '      fields:',
        `        - source: ${prefix}_\${5:status}`,
        'actions:',
        '  - name: ${6:Salespeople}',
        '    in: ${7:Customer}',
        '    run_page: ${8:14}$0',
      ),
  },
  {
    name: 'ge-pagefield',
    description: 'One field on a card page of the base',
    where: 'pages',
    body: ({ prefix, names }) =>
      lines(
        `extends: \${1:${names ? 'Customer Card' : 21}}`,
        'layout:',
        '  sections:',
        '    - name: ${2:General}',
        '      fields:',
        `        - source: ${prefix}_\${3:description}`,
        '          after: ${4:name}$0',
      ),
  },
  {
    name: 'ge-reportlayout',
    description: 'The layout of a printed report (its code: ge-report)',
    where: 'custom/reports',
    from: REPORTS_FROM,
    body: ({ layout }) =>
      lines(
        '# Positions and widths are millimetres; A4 portrait less these margins is 180 wide',
        'report:',
        `  id: \${1:${layout}}`,
        '  name: ${2:Customer List}',
        '  page:',
        '    size: A4',
        '    orientation: portrait',
        '    margins: {top: 12, bottom: 12, left: 15, right: 15}',
        '  font_size: 9',
        '  data_items:',
        '    - name: ${3:Customer}',
        '      sections:',
        '        - type: header',
        '          print_on_every_page: true',
        '          height: 14',
        '          elements:',
        '            - {text: TITLE, x: 0, y: 0, width: 110, bold: true, size: 12}',
        '            - {value: company_name, x: 0, y: 6, width: 110}',
        '            - {value: today, x: 130, y: 0, width: 50, align: right}',
        '            - {text: PAGE, x: 130, y: 4.5, width: 40, align: right}',
        '            - {page_no: true, x: 170, y: 4.5, width: 10, align: right}',
        '        - type: header',
        '          print_if: filter_text',
        '          height: 6',
        '          elements:',
        '            - {value: filter_text, x: 0, y: 0, width: 180, wrap: true}',
        '        - type: header',
        '          print_on_every_page: true',
        '          height: 7',
        '          elements:',
        '            - {caption: "${4:no}", x: 0, y: 0, width: 25, bold: true}',
        '            - {caption: "${5:name}", x: 26, y: 0, width: 110, bold: true}',
        '            - {caption: "${6:balance_lcy}", x: 140, y: 0, width: 40, align: right, bold: true}',
        '            - {line: true, x: 0, y: 5}',
        '        - type: body',
        '          height: 4.5',
        '          elements:',
        '            - {field: "${4:no}", x: 0, y: 0, width: 25}',
        '            - {field: "${5:name}", x: 26, y: 0, width: 110}',
        '            - {field: "${6:balance_lcy}", x: 140, y: 0, width: 40, align: right}',
        '        - type: footer',
        '          height: 8',
        '          elements:',
        '            - {text: TOTAL, x: 0, y: 2, width: 110, bold: true}',
        '            - {total: "${6:balance_lcy}", x: 140, y: 2, width: 40, align: right, bold: true}$0',
      ),
  },
  {
    name: 'ge-menu',
    description: 'An entry of the main menu',
    where: 'menus',
    body: ({ page }) =>
      lines(
        'extends: ${1:admin.yaml}',
        'items:',
        '  - in: ${2:Sales}',
        '    after: ${3:Customers}',
        '    name: ${4:Groups}',
        `    page_id: \${5:${page}}$0`,
      ),
  },
  {
    name: 'ge-texts',
    description: "The app's texts in one language",
    where: 'translations',
    body: ({ prefix }) =>
      lines(
        'tables:',
        `  ${prefix}_\${1:group}:`,
        '    caption: "${2:Group}"',
        '    fields:',
        '      code: "${3:Code}"',
        '      description: "${4:Description}"$0',
      ),
  },
  {
    name: 'ge-import',
    description: 'An import of a package of the base, with the name apps give it',
    where: 'go',
    body: () => lines(`import \${1|${PACKAGES.join(',')}|}$0`),
  },
  {
    name: 'ge-register',
    description: "The function that registers the app's logic",
    where: 'go',
    body: () =>
      lines(
        "// Register registers the app's business logic. It runs at startup, after the base",
        "// application's.",
        'func Register() {',
        '\t$0',
        '}',
      ),
  },
  {
    name: 'ge-tablelogic',
    description: 'Triggers of a table',
    where: 'go',
    imports: [TABLES],
    body: () =>
      lines(
        '// Register it in Register: gtables.Register${1:Customer}Logic(${2:customer}Logic{})',
        'type ${2:customer}Logic struct{}',
        '',
        '// OnInsert runs before a new record is inserted',
        'func (${2:customer}Logic) OnInsert(rec *gtables.${1:Customer}) error {',
        '\treturn nil',
        '}',
        '',
        '// OnModify runs before a record is modified',
        'func (${2:customer}Logic) OnModify(rec *gtables.${1:Customer}) error {',
        '\t$0',
        '\treturn nil',
        '}',
        '',
        '// OnValidate_${3:Name} runs when the field is validated',
        'func (${2:customer}Logic) OnValidate_${3:Name}(rec *gtables.${1:Customer}) error {',
        '\treturn nil',
        '}',
        '',
        "// OnBeforeInsert runs first; *handled = true skips every OnInsert, the base's too",
        'func (${2:customer}Logic) OnBeforeInsert(rec *gtables.${1:Customer}, handled *bool) error {',
        '\treturn nil',
        '}',
      ),
  },
  {
    name: 'ge-function',
    description: "A function a page's button calls",
    where: 'go',
    imports: [TABLES, RESULT, FUNCTIONS],
    body: ({ prefix }) => {
      const name = `${capitalized(prefix)}\${2:Reset}`;
      return lines(
        '// register${2:Reset} makes the function: call it in Register. A button runs it with',
        `// run_object: "table:\${1:Customer}.${name}"`,
        'func register${2:Reset}() {',
        `\tfunctions.Register("table", gtables.\${1:Customer}TableName, "${name}", functions.For(\${3:reset}))`,
        '}',
        '',
        'func ${3:reset}(rec *gtables.${1:Customer}) (fcodeunits.Result, error) {',
        '\t$0',
        '\terr := rec.ModifyOrError(true)',
        '\tif err != nil {',
        '\t\treturn fcodeunits.Result{}, err',
        '\t}',
        '\treturn fcodeunits.Result{Success: true, Refresh: true}, nil',
        '}',
      );
    },
  },
  {
    name: 'ge-subscribe',
    description: 'Logic that runs after a sales document is posted',
    where: 'go',
    imports: [SALES],
    body: () =>
      lines(
        '// Subscribe it in Register: salesposting.OnAfterPost.Subscribe(${1:afterSalesPost})',
        "// It runs in the posting's transaction: its error undoes the posting.",
        'func ${1:afterSalesPost}(e *salesposting.AfterPost) error {',
        '\tif e.InvoiceNo == "" {',
        '\t\treturn nil',
        '\t}',
        '\t$0',
        '\treturn nil',
        '}',
      ),
  },
  {
    name: 'ge-report',
    description: 'A printed report (its layout: ge-reportlayout in custom/reports)',
    where: 'go',
    from: REPORTS_FROM,
    imports: [TABLES, REPORTS],
    body: ({ prefix, report }) =>
      lines(
        '// ${2:customerList}ID is the number of the report. Its layout has the same number:',
        `// custom/reports/${report}-<name>.yaml`,
        `const \${2:customerList}ID = ${report}`,
        '',
        '// register${1:CustomerList} makes the report: call it in Register. A menu entry or a button',
        `// prints it with run_object: "report:${report}"`,
        'func register${1:CustomerList}() {',
        `\treports.Register(\${2:customerList}ID, "${prefix}-\${3:customer-list}", func() reports.Report {`,
        '\t\treturn &${2:customerList}{}',
        '\t})',
        '}',
        '',
        'type ${2:customerList} struct{}',
        '',
        'func (r *${2:customerList}) Definition() *reports.Definition {',
        '\treturn &reports.Definition{',
        '\t\tOnPreReport: func(run *reports.Run) error {',
        '\t\t\trun.SetHead() // the values company_name, today and user_id',
        '\t\t\treturn nil',
        '\t\t},',
        '\t\tDataItems: []*reports.DataItem{{',
        '\t\t\tName:                "${4:Customer}", // the data item of the layout',
        '\t\t\tTable:               gtables.${4:Customer}TableName,',
        '\t\t\tKey:                 []string{"${5:no}"},',
        '\t\t\tRequestFilterFields: []string{"${5:no}"},',
        '\t\t\tOnPreDataItem:       reports.Trigger(r.onPreDataItem),',
        '\t\t\tOnAfterGetRecord:    reports.Trigger(r.onAfterGetRecord),',
        '\t\t}},',
        '\t}',
        '}',
        '',
        'func (r *${2:customerList}) onPreDataItem(rec *gtables.${4:Customer}, run *reports.Run) error {',
        "\trun.SetFilterText(rec) // the value filter_text: the user's filters",
        '\treturn nil',
        '}',
        '',
        '// onAfterGetRecord runs for each record, before it is printed',
        'func (r *${2:customerList}) onAfterGetRecord(rec *gtables.${4:Customer}, run *reports.Run) error {',
        '\trec.CalcFields("${6:balance_lcy}") // a calculated field the layout prints',
        '\t$0',
        '\treturn nil',
        '}',
      ),
  },
  {
    name: 'ge-routine',
    description: 'A routine, run from the menu, a button or the Job Queue',
    where: 'go',
    from: ROUTINES_FROM,
    imports: [TABLES, ROUTINES],
    body: ({ routine }) =>
      lines(
        '// register${1:UpdateCustomers} makes the routine: call it in Register. A menu entry or a button',
        `// runs it with run_object: "codeunit:${routine}", and so can the Job Queue`,
        'func register${1:UpdateCustomers}() {',
        '\tcodeunits.RegisterRoutine(codeunits.Routine{',
        `\t\tID:   ${routine},`,
        '\t\tName: "${2:Update Customers}",',
        '\t\tRun:  ${3:updateCustomers},',
        '\t})',
        '}',
        '',
        '// ${3:updateCustomers} saves all its changes, or none when it returns an error',
        'func ${3:updateCustomers}(run *codeunits.RoutineRun) error {',
        '\treturn run.Transaction(func() error {',
        '\t\trec := gtables.New${4:Customer}(run)',
        '\t\tfor found := rec.FindSet(); found; found = rec.Next() {',
        '\t\t\t$0',
        '\t\t\terr := rec.ModifyOrError(true)',
        '\t\t\tif err != nil {',
        '\t\t\t\treturn err',
        '\t\t\t}',
        '\t\t}',
        '\t\treturn nil',
        '\t})',
        '}',
      ),
  },
  {
    name: 'ge-pagetriggers',
    description: 'Triggers of a page',
    where: 'go',
    from: REPORTS_FROM,
    imports: [TABLES, PAGES],
    body: () =>
      lines(
        '// register${1:CustomerCard}Triggers makes the triggers of page ${2:21}: call it in Register',
        'func register${1:CustomerCard}Triggers() {',
        '\tpages.OnOpenPage(${2:21}, open${1:CustomerCard})',
        '\tpages.OnNewRecord(${2:21}, new${1:CustomerCard})',
        '\tpages.OnAfterGetRecord(${2:21}, show${1:CustomerCard})',
        '}',
        '',
        '// open${1:CustomerCard} runs when the page opens: page.SetFilter sets a filter the user cannot remove',
        'func open${1:CustomerCard}(_ *gtables.${3:Customer}, page *pages.Open) error {',
        '\treturn nil',
        '}',
        '',
        '// new${1:CustomerCard} gives a new record its first values on this page',
        'func new${1:CustomerCard}(rec, xRec *gtables.${3:Customer}, belowXRec bool) {',
        '}',
        '',
        '// show${1:CustomerCard} runs for each record shown, in a list for every row: page.SetValue fills a',
        '// calculated field, page.SetEditable and page.SetVisible switch a field',
        'func show${1:CustomerCard}(rec *gtables.${3:Customer}, page *pages.Control) {',
        '\t$0',
        '}',
      ),
  },
];

/**
 * The snippets that fit a file, given its path from the app's folder (forward slashes), and the
 * base version in use.
 */
export function snippetsFor(path: string, version: string | undefined): Snippet[] {
  const known = SNIPPETS.filter(({ from }) => from === undefined || atLeast(version, from));
  if (path.split('/').some((part) => part.startsWith('.'))) {
    return [];
  }
  if (path.endsWith('.go')) {
    return known.filter((snippet) => snippet.where === 'go');
  }
  return /\.ya?ml$/.test(path)
    ? known.filter((snippet) => snippet.where !== 'go' && path.startsWith(`${snippet.where}/`))
    : [];
}

/** The text and place of the imports a Go file lacks: after its package line. */
export function missingImports(
  source: string,
  imports: readonly string[],
): { line: number; text: string } | undefined {
  const rows = source.split('\n');
  const line = rows.findIndex((row) => /^package\s+\w+/.test(row));
  const missing = imports.filter((spec) => !source.includes(spec.slice(spec.indexOf('"'))));
  if (line < 0 || missing.length === 0) {
    return undefined;
  }
  return { line: line + 1, text: `\n${missing.map((spec) => `import ${spec}\n`).join('')}` };
}

/** The text a snippet gives when every placeholder keeps its proposal. */
export function expand(body: string): string {
  const values = new Map<string, string>();
  for (const [, index, value = ''] of body.matchAll(/\$\{(\d+):([^}]*)\}/g)) {
    values.set(index, value);
  }
  for (const [, index, choices = ''] of body.matchAll(/\$\{(\d+)\|([^|]*)\|\}/g)) {
    values.set(index, choices.split(',')[0]);
  }
  return body.replaceAll(
    /\$\{(\d+)(?::[^}]*|\|[^|]*\|)?\}|\$(\d+)/g,
    (_match, braced: string | undefined, plain: string | undefined) =>
      values.get(braced ?? plain!) ?? '',
  );
}
