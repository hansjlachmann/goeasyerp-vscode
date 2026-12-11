import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  entryFor,
  isAmbiguous,
  parseEntry,
  readCatalog,
  referenceIn,
  yamlText,
} from '../../src/base/catalog';

const TABLE = `# A comment before the section
table:
  id: 18
  name: "Customer"   # shown in lists
  description: "Customers (table 18)"
  fields:
    - name: no
      no: 1
      id: 99
`;

describe('a base definition', () => {
  it('gives its id, name and description, not those of its fields', () => {
    expect(parseEntry(TABLE, 'table')).toEqual({
      id: 18,
      name: 'Customer',
      description: 'Customers (table 18)',
    });
  });

  it('may have its keys in any order, with plain or quoted names', () => {
    const text = 'page:\n  type: Card\n\n  name: Customer Card\n  id: 21\n';
    expect(parseEntry(text, 'page')).toEqual({ id: 21, name: 'Customer Card' });
  });

  it('is not an entry without an id or a name, or of the other kind', () => {
    expect(parseEntry('table:\n  name: X\n', 'table')).toBeUndefined();
    expect(parseEntry('table:\n  id: 1\n', 'table')).toBeUndefined();
    expect(parseEntry(TABLE, 'page')).toBeUndefined();
    expect(parseEntry('menu:\n  - name: Job Queue\n', 'table')).toBeUndefined();
    expect(parseEntry('', 'table')).toBeUndefined();
  });
});

describe('the catalog of a base source', () => {
  let source: string;
  beforeEach(async () => {
    source = await mkdtemp(join(tmpdir(), 'goeasyerp-catalog-'));
    const tables = join(source, 'backend/definitions/tables');
    await mkdir(tables, { recursive: true });
    await writeFile(join(tables, 'customer.yaml'), TABLE);
    await writeFile(join(tables, 'item.yaml'), 'table:\n  id: 27\n  name: Item\n');
    await writeFile(join(tables, 'broken.yaml'), 'table: [\n');
    await writeFile(join(tables, 'notes.txt'), 'table:\n  id: 5\n  name: Notes\n');
  });
  afterEach(() => rm(source, { recursive: true, force: true }));

  it('lists the tables by name, and skips what is no table', async () => {
    expect((await readCatalog(source, 'table')).map((entry) => [entry.name, entry.id])).toEqual([
      ['Customer', 18],
      ['Item', 27],
    ]);
  });

  it('is empty where the source has no such folder', async () => {
    expect(await readCatalog(source, 'page')).toEqual([]);
    expect(await readCatalog(join(source, 'nothing'), 'table')).toEqual([]);
  });
});

describe('a reference to a table or page of the base', () => {
  it('is found by the folder of the file and the key of the line', () => {
    expect(referenceIn('tables/18-customer.extend.yaml', 'extends_table: 18')).toMatchObject({
      kind: 'table',
      as: 'number',
      start: 15,
      end: 17,
    });
    expect(referenceIn('pages/21-card.extend.yaml', 'extends: ')).toMatchObject({
      kind: 'page',
      as: 'number',
      start: 9,
      end: 9,
    });
    expect(referenceIn('menus/admin.extend.yaml', '      - page_id: 22 # list')).toMatchObject({
      kind: 'page',
      start: 17,
      end: 19,
    });
    expect(referenceIn('custom/pages/50000-g.yaml', '  source_table: Cust')).toMatchObject({
      kind: 'table',
      as: 'name',
    });
  });

  it('is not found in another folder, for another key or in another kind of file', () => {
    expect(referenceIn('custom/tables/t.yaml', 'extends_table: 18')).toBeUndefined();
    expect(referenceIn('tables/18-x.extend.yaml', 'extends: 18')).toBeUndefined();
    expect(referenceIn('pages/21-x.extend.yaml', 'source_table: Customer')).toBeUndefined();
    expect(referenceIn('tables/18-x.extend.yaml', 'name: extends_table: 18')).toBeUndefined();
    expect(referenceIn('tables/readme.md', 'extends_table: 18')).toBeUndefined();
    expect(referenceIn('.outside', 'extends_table: 18')).toBeUndefined();
  });
});

describe('a reference by name', () => {
  it('takes a name with spaces up to a comment', () => {
    const line = 'extends: Customer Card  # the card';
    expect(referenceIn('pages/21-c.extend.yaml', line)).toMatchObject({
      named: true,
      start: 9,
      end: 22,
    });
    expect(referenceIn('menus/admin.extend.yaml', 'page_id: 22')?.named).toBeUndefined();
  });

  it('finds a name two objects share, letter case, spaces and underscores aside', () => {
    const entries = [
      { id: 48, name: 'Sales Orders' },
      { id: 9305, name: 'sales_orders' },
      { id: 21, name: 'Customer Card' },
    ];
    expect(isAmbiguous(entries, entries[0])).toBe(true);
    expect(isAmbiguous(entries, entries[1])).toBe(true);
    expect(isAmbiguous(entries, entries[2])).toBe(false);
  });
});

describe('the entry a reference names', () => {
  const entries = [
    { id: 21, name: 'Customer Card' },
    { id: 48, name: 'Sales Orders' },
    { id: 9305, name: 'Sales Orders' },
  ];

  it('is found by number or by name', () => {
    expect(entryFor(entries, 21)?.id).toBe(21);
    expect(entryFor(entries, '21')?.id).toBe(21);
    expect(entryFor(entries, 'customer_card')?.id).toBe(21);
  });

  it('is not found by a name two entries have', () => {
    expect(entryFor(entries, 'Sales Orders')).toBeUndefined();
    expect(entryFor(entries, 9305)?.id).toBe(9305);
  });
});

describe('a name as a YAML value', () => {
  it('stays as it is when it reads the same, else gets quotes', () => {
    expect(yamlText('Customer')).toBe('Customer');
    expect(yamlText('G/L Account')).toBe('G/L Account');
    expect(yamlText("Cust. Ledger Entry's")).toBe("Cust. Ledger Entry's");
    expect(yamlText('No')).toBe('"No"');
    expect(yamlText('Ratio: 1')).toBe('"Ratio: 1"');
    expect(yamlText('#1')).toBe('"#1"');
    expect(yamlText('Ends ')).toBe('"Ends "');
  });
});
