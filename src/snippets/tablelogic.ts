/** Snippets for the triggers of each table an app may add logic to: ge-tablelogic-<Table>. */
import { readdir, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { parseEntry } from '../base/catalog';
import { tableFields } from '../base/pagefields';

/** A table an app may register triggers for, with what its snippet needs. */
export interface LogicTable {
  /** The table's Go type: SalesHeader. */
  type: string;
  /** The table's name in its definition: Sales_Header. */
  name: string;
  /** Its fields as the record names them: No, Sell_to_customer_no … */
  fields: string[];
}

/** The tables the merged base has a Register…Logic for, as Go writes them. */
export function registeredTypes(code: string): string[] {
  return [...code.matchAll(/^func Register(\w+)Logic\(/gm)].map(([, type]) => type);
}

/** The tables an app's code registers logic for. */
export function registeredIn(code: string): string[] {
  return [...code.matchAll(/\bRegister(\w+)Logic\(/g)].map(([, type]) => type);
}

/**
 * The record types the base closes to apps: the lists closedRecords and apiClosedTables of its
 * app audit. None for a base without them.
 */
export function closedTypes(audit: string): string[] {
  const closed: string[] = [];
  for (const list of ['closedRecords', 'apiClosedTables']) {
    const start = audit.search(new RegExp(`var ${list}\\s*=`));
    if (start >= 0) {
      // the list ends at the first empty line
      const end = audit.indexOf('\n\n', start);
      const block = audit.slice(start, end < 0 ? undefined : end);
      closed.push(...[...block.matchAll(/"(\w+)"/g)].map(([, name]) => name));
    }
  }
  return closed;
}

/** A table's Go type from its name: G_L_Entry → GLEntry. */
export function goType(name: string): string {
  return name.replaceAll(/[^A-Za-z0-9]/g, '');
}

/** A field as the record names it: sell_to_customer_no → Sell_to_customer_no. */
export function recordField(name: string): string {
  return name.charAt(0).toUpperCase() + name.slice(1);
}

const lowerFirst = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);

/** The snippet's text, and the line that registers the logic. */
export function tableLogicSnippet(
  table: LogicTable,
  prefix: string,
): { name: string; body: string; register: string } {
  const logic = `${lowerFirst(table.type)}Logic`;
  // the app's own fields first, then the table's
  const own = (field: string) => field.toLowerCase().startsWith(`${prefix.toLowerCase()}_`);
  const fields = [...table.fields.filter(own), ...table.fields.filter((field) => !own(field))];
  const validate = fields.length > 0 ? `\${1|${fields.join(',')}|}` : '${1:Field}';
  const record = `rec *gtables.${table.type}`;
  const body = [
    `type ${logic} struct{}`,
    '',
    `// OnValidate_$1 runs when the field is changed, after the base's trigger`,
    `func (${logic}) OnValidate_${validate}(${record}) error {`,
    '\t$0',
    '\treturn nil',
    '}',
    '',
    '// OnInsert runs before a new record is inserted: set fields on rec, it is saved afterwards',
    `func (${logic}) OnInsert(${record}) error {`,
    '\treturn nil',
    '}',
    '',
    '// OnModify runs before a record is modified; rec.XRec() is the record as it was',
    `func (${logic}) OnModify(${record}) error {`,
    '\treturn nil',
    '}',
    '',
  ].join('\n');
  return {
    name: `ge-tablelogic-${table.type}`,
    body,
    register: `gtables.Register${table.type}Logic(${logic}{})`,
  };
}

/**
 * Where to put the registration: on the line after "func Register() {", unless the file has it
 * already. Undefined when the file has no Register function.
 */
export function registerPlace(source: string, register: string): number | undefined {
  if (source.includes(register)) {
    return undefined;
  }
  const line = source.split('\n').findIndex((row) => /^func Register\(\)\s*\{\s*$/.test(row));
  return line < 0 ? undefined : line + 1;
}

/** Reads the tables of the merged base that an app may add logic to, from the work copy. */
export async function readLogicTables(work: string, source: string): Promise<LogicTable[]> {
  const generated = join(work, 'backend/generated/tables');
  let code = '';
  for (const name of await readdir(generated)) {
    if (name.endsWith('.go')) {
      code += await readFile(join(generated, name), 'utf8');
    }
  }
  const audit = join(source, 'backend/foundation/appaudit');
  let rules = '';
  for (const name of await readdir(audit).catch(() => [] as string[])) {
    if (name.endsWith('.go') && !name.endsWith('_test.go')) {
      rules += await readFile(join(audit, name), 'utf8');
    }
  }
  const closed = new Set(closedTypes(rules));

  const definitions = join(work, 'backend/definitions/tables');
  const tables = new Map<string, LogicTable>();
  const posted = new Set<string>();
  for (const name of await readdir(definitions)) {
    if (!name.endsWith('.yaml')) {
      continue;
    }
    const text = await readFile(join(definitions, name), 'utf8');
    const entry = parseEntry(text, 'table');
    if (!entry) {
      continue;
    }
    const type = goType(entry.name);
    // the base does not use an app's logic for a table that only posting writes
    if (/^ {2}posted:\s*true\b/m.test(text)) {
      posted.add(type);
    }
    const fields = tableFields(text).map((field) => recordField(field.name));
    tables.set(type, { type, name: entry.name, fields });
  }
  return registeredTypes(code)
    .filter((type) => !closed.has(type) && !posted.has(type) && tables.has(type))
    .map((type) => tables.get(type)!)
    .sort((a, b) => a.type.localeCompare(b.type, 'en'));
}

/** The time the work copy's table code was last generated: when it changes, read again. */
export async function generatedAt(work: string): Promise<number | undefined> {
  return stat(join(work, 'backend/generated/tables/tables_gen.go')).then(
    (info) => info.mtimeMs,
    () => undefined,
  );
}
