import { isMap, isScalar, isSeq, LineCounter, parse, parseDocument, type Document } from 'yaml';

/** A field of a table, as a page names it: by its name. */
export interface TableField {
  name: string;
  caption?: string;
  type?: string;
}

/** What a line of a page's file asks for. */
export interface Slot {
  /**
   * `source` names a field of the table; `anchor` (after, before) names a field the page has;
   * `section` and `action` name the section or action a new one goes after or before; `button`
   * names the menu button a new action goes into.
   */
  kind: 'source' | 'anchor' | 'section' | 'action' | 'button';
  /** The menu button an action is added to (`in:`): its name, or the path of names. */
  in?: string[];
  /** The card section the line is in; undefined in a list's repeater. */
  section?: string;
  repeater: boolean;
  /** The base page an extension file extends: its number, or its name. */
  extends?: number | string;
  /** The table a page of the app's own shows. */
  sourceTable?: string;
}

export type Path = (string | number)[];

const KEYS = new Set(['source', 'after', 'before', 'in']);

/**
 * What the line of a page file is, when it is the `source`, `after` or `before` of a field of a
 * card section or a list's repeater. The file may be a page extension (the layout at the top) or
 * a page of the app's own (under "page:"). The text may be unfinished; a line it cannot place
 * answers undefined.
 */
export function slotAt(text: string, line: number): Slot | undefined {
  const counter = new LineCounter();
  const document = parseDocument(text, { lineCounter: counter });
  const lineOf = (offset: number) => counter.linePos(offset).line - 1;
  const path = pathAt(document, lineOf, line);
  if (!path) {
    return undefined;
  }
  // A value that is a list (in: [Sales, Reports]) counts as the key it belongs to.
  while (typeof path.at(-1) === 'number') {
    path.pop();
  }
  const own = path[0] === 'page';
  const root: Path = own ? ['page'] : [];
  const inner = own ? path.slice(1) : path;
  const key = inner.at(-1);
  if (typeof key !== 'string' || !KEYS.has(key)) {
    return undefined;
  }
  const kind = key === 'source' ? 'source' : 'anchor';
  const anchor = key === 'after' || key === 'before';
  const extended = document.get('extends');
  const sourceTable = document.getIn([...root, 'source_table']);
  const base = {
    kind,
    ...(typeof extended === 'number' || typeof extended === 'string' ? { extends: extended } : {}),
    ...(typeof sourceTable === 'string' ? { sourceTable } : {}),
  } as const;
  // actions[n].in / .after / .before
  if (inner.length === 3 && inner[0] === 'actions' && (anchor || key === 'in')) {
    const js = document.toJS() as Record<string, unknown>;
    const page = (own ? js.page : js) as { actions?: { in?: unknown }[] } | undefined;
    const list = page?.actions;
    const into = list?.[inner[1] as number]?.in;
    const path = (Array.isArray(into) ? into : [into]).filter(
      (name): name is string => typeof name === 'string',
    );
    return {
      ...base,
      kind: key === 'in' ? 'button' : 'action',
      repeater: false,
      ...(path.length > 0 ? { in: path } : {}),
    };
  }
  // layout.sections[n].after / .before
  if (anchor && inner.length === 4 && inner[0] === 'layout' && inner[1] === 'sections') {
    return { ...base, kind: 'section', repeater: false };
  }
  // layout.sections[n].fields[m].<key>
  if (
    key !== 'in' &&
    inner.length === 6 &&
    inner[0] === 'layout' &&
    inner[1] === 'sections' &&
    inner[3] === 'fields'
  ) {
    const name = document.getIn([...root, 'layout', 'sections', inner[2], 'name']);
    return {
      ...base,
      repeater: false,
      ...(typeof name === 'string' ? { section: name } : {}),
    };
  }
  // layout.repeater.fields[m].<key>
  if (
    key !== 'in' &&
    inner.length === 5 &&
    inner[0] === 'layout' &&
    inner[1] === 'repeater' &&
    inner[2] === 'fields'
  ) {
    return { ...base, repeater: true };
  }
  return undefined;
}

/** The keys and list positions from the top of the document to the line, as far as there are. */
export function pathAt(
  document: Document.Parsed,
  lineOf: (offset: number) => number,
  line: number,
): Path | undefined {
  const covers = (start: number, end: number) =>
    lineOf(start) <= line && line <= lineOf(Math.max(start, end - 1));
  const path: Path = [];
  let node: unknown = document.contents;
  for (let depth = 0; depth < 20; depth++) {
    if (isMap(node)) {
      const pair = node.items.find((candidate) => {
        const start = (candidate.key as { range?: number[] }).range?.[0];
        const value = candidate.value as { range?: number[] } | null;
        const end = value?.range?.[1] ?? (candidate.key as { range?: number[] }).range?.[1];
        return start !== undefined && end !== undefined && covers(start, end);
      });
      if (!pair || !isScalar(pair.key)) {
        return path.length > 0 ? path : undefined;
      }
      path.push(String(pair.key.value));
      node = pair.value;
    } else if (isSeq(node)) {
      const index = node.items.findIndex((item) => {
        const range = (item as { range?: number[] } | null)?.range;
        return range !== undefined && covers(range[0], range[1]);
      });
      if (index < 0) {
        return path;
      }
      path.push(index);
      node = node.items[index];
    } else {
      return path;
    }
  }
  return path;
}

function asFields(list: unknown): TableField[] {
  if (!Array.isArray(list)) {
    return [];
  }
  const fields: TableField[] = [];
  for (const item of list as {
    name?: unknown;
    caption?: unknown;
    type?: unknown;
  }[]) {
    if (typeof item?.name === 'string' && item.name !== '') {
      fields.push({
        name: item.name,
        ...(typeof item.caption === 'string' ? { caption: item.caption } : {}),
        ...(typeof item.type === 'string' ? { type: item.type } : {}),
      });
    }
  }
  return fields;
}

function read(text: string): unknown {
  try {
    return parse(text);
  } catch {
    return undefined;
  }
}

/** The fields of a table definition. */
export function tableFields(text: string): TableField[] {
  return asFields((read(text) as { table?: { fields?: unknown } } | null)?.table?.fields);
}

/** The fields a table extension adds, and the table it extends: its number, or its name. */
export function extensionFields(
  text: string,
): { table: number | string; fields: TableField[] } | undefined {
  const file = read(text) as {
    extends_table?: unknown;
    fields?: unknown;
  } | null;
  return typeof file?.extends_table === 'number' || typeof file?.extends_table === 'string'
    ? { table: file.extends_table, fields: asFields(file.fields) }
    : undefined;
}

/** The fields a page shows. */
export interface PageLayout {
  sourceTable?: string;
  sections: { name: string; sources: string[] }[];
  repeater: string[];
  /** The buttons and menu items of the page, with the items of a menu button inside it. */
  actions: Action[];
}

export interface Action {
  name: string;
  items: Action[];
}

const sources = (fields: unknown): string[] =>
  Array.isArray(fields)
    ? (fields as { source?: unknown }[]).flatMap((field) =>
        typeof field?.source === 'string' ? [field.source] : [],
      )
    : [];

/** The sections and columns of a page definition or of a page extension. */
export function pageLayout(text: string): PageLayout {
  const file = read(text) as Record<string, unknown> | null;
  const page = (file && typeof file.page === 'object' ? file.page : file) as {
    source_table?: unknown;
    layout?: { sections?: unknown; repeater?: { fields?: unknown } };
    actions?: unknown;
  } | null;
  const sections = Array.isArray(page?.layout?.sections)
    ? (page.layout.sections as { name?: unknown; fields?: unknown }[]).flatMap((section) =>
        typeof section?.name === 'string'
          ? [{ name: section.name, sources: sources(section.fields) }]
          : [],
      )
    : [];
  return {
    ...(typeof page?.source_table === 'string' ? { sourceTable: page.source_table } : {}),
    sections,
    repeater: sources(page?.layout?.repeater?.fields),
    actions: actionsOf(page?.actions),
  };
}

function actionsOf(list: unknown): Action[] {
  return Array.isArray(list)
    ? (list as { name?: unknown; items?: unknown }[]).flatMap((action) =>
        typeof action?.name === 'string'
          ? [{ name: action.name, items: actionsOf(action.items) }]
          : [],
      )
    : [];
}

/** The menu button of a name, at any depth, or the one a path of names leads to. */
function findButton(actions: Action[], path: string[]): Action | undefined {
  if (path.length === 1) {
    for (const action of actions) {
      const found = action.name === path[0] ? action : findButton(action.items, path);
      if (found) {
        return found;
      }
    }
    return undefined;
  }
  let level = actions;
  let found: Action | undefined;
  for (const name of path) {
    found = level.find((action) => action.name === name);
    level = found?.items ?? [];
  }
  return found;
}

/** The names of the actions an action can go after or before: those of the page's top level, or of a menu button. */
export function actionNames(actions: Action[], into?: string[]): string[] {
  const level = into ? (findButton(actions, into)?.items ?? []) : actions;
  return level.map((action) => action.name);
}

/** The names of the menu buttons of a page, at any depth. */
export function buttonNames(actions: Action[]): string[] {
  return actions.flatMap((action) =>
    action.items.length > 0 ? [action.name, ...buttonNames(action.items)] : [],
  );
}
