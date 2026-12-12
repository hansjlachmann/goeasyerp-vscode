import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { entryFor, sameName, type Entry } from '../base/catalog';
import type { Catalogs } from '../base/catalogs';
import { extensionFields, tableFields, type TableField } from '../base/pagefields';
import { ownTableName } from '../base/relations';
import { readOpen } from './editing';

/**
 * The fields of a table by its name: the base's with those the app's extensions add, or those of
 * a table of the app's own.
 */
export async function fieldsOfTable(
  directory: string,
  catalogs: Catalogs,
  name: string,
): Promise<TableField[]> {
  const tables = await catalogs.get('table');
  const table = tables && entryFor(tables.entries, name);
  if (table?.file) {
    const own = tableFields(await readFile(table.file, 'utf8').catch(() => ''));
    return [...own, ...(await addedFields(directory, table))];
  }
  for (const text of await ownTables(directory)) {
    const own = ownTableName(text);
    if (own !== undefined && sameName(own, name)) {
      return tableFields(text);
    }
  }
  return [];
}

/** The texts of the app's own table files. */
export async function ownTables(directory: string): Promise<string[]> {
  const files = await yamlFiles(join(directory, 'custom/tables'));
  return Promise.all(files.map((file) => readOpen(file).catch(() => '')));
}

/** The fields the app's table extensions add to a base table. */
async function addedFields(directory: string, table: Entry): Promise<TableField[]> {
  const fields: TableField[] = [];
  for (const file of await yamlFiles(join(directory, 'tables'))) {
    const extension = extensionFields(await readOpen(file).catch(() => ''));
    const reference = extension?.table;
    if (
      reference !== undefined &&
      (typeof reference === 'number' ? reference === table.id : sameName(reference, table.name))
    ) {
      fields.push(...(extension?.fields ?? []));
    }
  }
  return fields;
}

/** The YAML files below a folder, or none when it is not there. */
async function yamlFiles(folder: string): Promise<string[]> {
  const names = await readdir(folder, { recursive: true }).catch(() => [] as string[]);
  return names.filter((name) => name.endsWith('.yaml')).map((name) => join(folder, name));
}
