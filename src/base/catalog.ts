import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parse } from 'yaml';

export type Kind = 'table' | 'page';

/** A table or page of the base application. */
export interface Entry {
  id: number;
  name: string;
  description?: string;
  /** The definition file; set where the entries are read from a source. */
  file?: string;
}

const FOLDERS: Record<Kind, string> = {
  table: 'backend/definitions/tables',
  page: 'backend/definitions/pages',
};

function scalar(text: string): unknown {
  try {
    return parse(text);
  } catch {
    return undefined;
  }
}

/**
 * The id, name and description of a definition file: the keys at the first level of its
 * "table:" or "page:" section. Not the whole file is parsed; the fields and sections are skipped.
 */
export function parseEntry(text: string, kind: Kind): Entry | undefined {
  const lines = text.split(/\r?\n/);
  const start = lines.findIndex((line) => line.trimEnd() === `${kind}:`);
  if (start < 0) {
    return undefined;
  }
  const found: Record<string, unknown> = {};
  let indent: number | undefined;
  for (const line of lines.slice(start + 1)) {
    if (line.trim() === '' || line.trimStart().startsWith('#')) {
      continue;
    }
    const spaces = line.length - line.trimStart().length;
    if (spaces === 0) {
      break; // the end of the section
    }
    indent ??= spaces;
    const key = /^(id|name|description):[ \t]*(.*)$/.exec(line.slice(indent));
    if (spaces === indent && key) {
      found[key[1]] = scalar(key[2]);
    }
  }
  const { id, name, description } = found;
  if (!Number.isInteger(id) || typeof name !== 'string' || name === '') {
    return undefined;
  }
  return {
    id: id as number,
    name,
    ...(typeof description === 'string' && description ? { description } : {}),
  };
}

/** The tables or pages of a base's source, by name. Empty when the source is not there. */
export async function readCatalog(source: string, kind: Kind): Promise<Entry[]> {
  const folder = join(source, FOLDERS[kind]);
  const files = await readdir(folder).catch(() => [] as string[]);
  const entries = await Promise.all(
    files
      .filter((file) => file.endsWith('.yaml'))
      .map(async (file): Promise<Entry | undefined> => {
        const text = await readFile(join(folder, file), 'utf8').catch(() => '');
        const entry = parseEntry(text, kind);
        return entry ? { ...entry, file: join(folder, file) } : undefined;
      }),
  );
  return entries
    .filter((entry): entry is Entry => entry !== undefined)
    .sort((a, b) => a.name.localeCompare(b.name) || a.id - b.id);
}

/** A key of an app's file whose value names a table or page of the base. */
interface Rule {
  folder: string;
  key: string;
  kind: Kind;
  /** What is written: the object's number, or its name. */
  as: 'number' | 'name';
  /** Also takes the object's name, from the base release that reads names (NAMES_FROM). */
  named?: boolean;
}

const RULES: Rule[] = [
  { folder: 'tables/', key: 'extends_table', kind: 'table', as: 'number', named: true },
  { folder: 'pages/', key: 'extends', kind: 'page', as: 'number', named: true },
  { folder: 'menus/', key: 'page_id', kind: 'page', as: 'number' },
  { folder: 'custom/pages/', key: 'source_table', kind: 'table', as: 'name' },
];

export interface Reference extends Rule {
  /** The column where the value starts. */
  start: number;
  /** The column where the value ends: the first space or comment after it. */
  end: number;
}

/** The reference a line of a file holds, when the file and the key are one that names an object. */
export function referenceIn(path: string, line: string): Reference | undefined {
  if (!path.endsWith('.yaml')) {
    return undefined;
  }
  for (const rule of RULES) {
    if (!path.startsWith(rule.folder)) {
      continue;
    }
    const head = new RegExp(`^[ \\t]*(?:-[ \\t]+)?${rule.key}:[ \\t]*`).exec(line);
    if (head) {
      const start = head[0].length;
      // up to a comment: a name may hold spaces
      const end =
        start +
        line
          .slice(start)
          .replace(/(?:^|\s+)#.*$/, '')
          .trimEnd().length;
      return { ...rule, start, end };
    }
  }
  return undefined;
}

/** A name as the base compares it: letter case, spaces and underscores do not matter. */
function normalized(name: string): string {
  return name.toLowerCase().replaceAll(/[\s_]+/g, '');
}

/** Whether two names are the same to the base: letter case, spaces and underscores aside. */
export function sameName(a: string, b: string): boolean {
  return normalized(a) === normalized(b);
}

/** The entry a reference names, by number or by name; none when the name fits several. */
export function entryFor(entries: Entry[], reference: number | string): Entry | undefined {
  const id =
    typeof reference === 'number'
      ? reference
      : /^\d+$/.test(reference)
        ? Number(reference)
        : undefined;
  if (id !== undefined) {
    return entries.find((entry) => entry.id === id);
  }
  const found = entries.filter((entry) => sameName(entry.name, String(reference)));
  return found.length === 1 ? found[0] : undefined;
}

/** Whether another entry has the same name: the base refuses such a name, it needs the number. */
export function isAmbiguous(entries: Entry[], entry: Entry): boolean {
  return entries.some(
    (other) => other.id !== entry.id && normalized(other.name) === normalized(entry.name),
  );
}

const WORDS = /^(true|false|null|yes|no|on|off|y|n|~)$/i;

/** A name as a YAML value: as it is when it reads the same, else in quotes. */
export function yamlText(name: string): string {
  return /^[A-Za-z0-9][A-Za-z0-9 _./()&'-]*$/.test(name) && !name.endsWith(' ') && !WORDS.test(name)
    ? name
    : JSON.stringify(name);
}
