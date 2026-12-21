/** The texts an app's definitions need in its translation files. */
import { Document, isMap, isScalar, parse, parseDocument, Scalar } from 'yaml';
import { entryFor, type Entry } from './catalog';

export type TextFile = 'tables' | 'pages' | 'common';

/** A text of the app: its key, and the text to start with. */
export interface Text {
  key: string[];
  text: string;
}

/** A text the app's definitions need, with the file it belongs in. */
export interface NeededText extends Text {
  file: TextFile;
}

/** A definition file of the app, by its path in the app's folder. */
export interface Definition {
  path: string;
  content: string;
}

export interface BaseObjects {
  tables: Entry[];
  pages: Entry[];
}

/** A name's translation key, as the base makes it: "Loyalty Tiers" → "loyalty_tiers". */
export function translationKey(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
}

type Node = Record<string, unknown>;

const node = (value: unknown): Node =>
  typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Node) : {};
const list = (value: unknown): Node[] => (Array.isArray(value) ? value.map(node) : []);
const word = (value: unknown): string | undefined =>
  typeof value === 'string' && value !== '' ? value : undefined;

/**
 * The texts of the definitions: captions of tables, fields, option values and pages, and the
 * names of sections, actions and menu entries. A file that is not valid YAML answers in `broken`.
 */
export function neededTexts(
  definitions: Definition[],
  base: BaseObjects,
  prefix: string,
): { texts: NeededText[]; broken: string[] } {
  const texts = new Map<string, NeededText>();
  const broken: string[] = [];

  /** An English text from a name: "lp_BlockedCredit" → "Blocked Credit". */
  const english = (name: string) =>
    name
      .replace(new RegExp(`^${prefix}[_ ]`, 'i'), '')
      .replace(/_/g, ' ')
      .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
      .replace(/^[a-z]/, (letter) => letter.toUpperCase()) || name;

  const add = (file: TextFile, key: string[], text: string) => {
    const id = key.join('.');
    if (key.every((part) => part !== '') && !texts.has(id)) {
      texts.set(id, { file, key, text });
    }
  };

  const fields = (table: string, value: unknown) => {
    for (const field of list(value)) {
      const name = word(field.name);
      if (!name) {
        continue;
      }
      add('tables', ['tables', table, 'fields', name], word(field.caption) ?? english(name));
      const seen = new Map<string, number>();
      for (const option of Array.isArray(field.options) ? field.options : []) {
        const key = translationKey(String(option));
        if (key) {
          // a second value with the same key gets a number, as in the base
          const count = (seen.get(key) ?? 0) + 1;
          seen.set(key, count);
          const unique = count > 1 ? `${key}_${count}` : key;
          add('tables', ['tables', table, 'options', name, unique], String(option));
        }
      }
    }
  };

  const named = (group: 'sections' | 'actions' | 'menu', item: Node) => {
    const name = word(item.name);
    if (name) {
      add('common', ['common', group, translationKey(name)], word(item.caption) ?? name);
    }
  };

  const actions = (value: unknown) => {
    for (const action of list(value)) {
      named('actions', action);
      actions(action.items);
    }
  };

  const menu = (value: unknown) => {
    for (const item of list(value)) {
      named('menu', item);
      menu(item.items);
    }
  };

  /** A page's layout and actions; `page` is the key of the page they are on. */
  const layout = (page: string | undefined, root: Node) => {
    const sections = list(node(root.layout).sections);
    for (const section of sections) {
      named('sections', section);
      actions(node(section.matrix).actions);
    }
    actions(root.actions);
    if (!page) {
      return;
    }
    // a field with a caption of its own, not its table field's
    const places = [...sections, node(node(root.layout).repeater)];
    for (const field of places.flatMap((place) => list(place.fields))) {
      const source = word(field.source);
      const caption = word(field.caption);
      if (source && caption) {
        add('pages', ['pages', page, 'fields', source], caption);
      }
    }
  };

  for (const { path, content } of definitions) {
    let file: Node;
    try {
      file = node(parse(content));
    } catch {
      broken.push(path);
      continue;
    }
    if (path.startsWith('custom/tables/')) {
      const table = node(file.table);
      const name = word(table.name);
      if (name) {
        const key = translationKey(name);
        add('tables', ['tables', key, 'caption'], word(table.caption) ?? english(name));
        fields(key, table.fields);
      }
    } else if (path.startsWith('custom/pages/')) {
      const page = node(file.page);
      const name = word(page.name);
      if (name) {
        const key = translationKey(name);
        add('pages', ['pages', key, 'caption'], word(page.caption) ?? english(name));
        layout(key, page);
      }
    } else if (path.startsWith('tables/')) {
      const reference = file.extends_table;
      const table =
        typeof reference === 'number' || typeof reference === 'string'
          ? entryFor(base.tables, reference)
          : undefined;
      if (table) {
        fields(translationKey(table.name), file.fields);
      }
    } else if (path.startsWith('pages/')) {
      const reference = file.extends;
      const page =
        typeof reference === 'number' || typeof reference === 'string'
          ? entryFor(base.pages, reference)
          : undefined;
      layout(page && translationKey(page.name), file);
    } else if (path.startsWith('menus/')) {
      menu(file.items);
    }
  }
  return { texts: [...texts.values()], broken };
}

/** The keys of a translation file, as "a.b.c"; undefined when it is not valid YAML. */
export function translationKeys(content: string): string[] | undefined {
  let file: unknown;
  try {
    file = parse(content);
  } catch {
    return undefined;
  }
  const keys: string[] = [];
  const walk = (value: unknown, path: string[]) => {
    for (const [key, child] of Object.entries(node(value))) {
      if (typeof child === 'object' && child !== null) {
        walk(child, [...path, key]);
      } else if (child !== null) {
        keys.push([...path, key].join('.'));
      }
    }
  };
  walk(file, []);
  return keys;
}

/**
 * The file's content with the texts added; what is there stays, comments too. A text whose place
 * holds something else is left out. `mark` is a comment put after each added text.
 */
export function addTexts(content: string, texts: Text[], mark?: string): string {
  const parsed = parseDocument(content);
  const document = isMap(parsed.contents) ? parsed : new Document({});
  if (!isMap(parsed.contents)) {
    document.commentBefore = parsed.commentBefore;
  }
  for (const { key, text } of texts) {
    let place = document.contents;
    for (const [depth, name] of key.entries()) {
      if (!isMap(place)) {
        break;
      }
      // a report's number may be written without quotes, which makes it a number
      const same = place.items.find(({ key }) => String(isScalar(key) ? key.value : key) === name);
      const part = same ? same.key : name;
      const child: unknown = place.get(part, true);
      if (depth === key.length - 1) {
        if (child === undefined || (isScalar(child) && child.value === null)) {
          const value = new Scalar(text);
          value.type = Scalar.QUOTE_DOUBLE;
          value.comment = mark ? ` ${mark}` : undefined;
          place.set(part, value);
        }
      } else if (child === undefined || (isScalar(child) && child.value === null)) {
        const map = document.createNode({});
        map.flow = false;
        place.set(part, map);
        place = map;
      } else {
        place = child as typeof place;
      }
    }
  }
  if (isMap(document.contents)) {
    document.contents.flow = false;
  }
  return document.toString({ lineWidth: 0 });
}
