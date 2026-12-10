import {
  isMap,
  isScalar,
  isSeq,
  LineCounter,
  parse,
  parseDocument,
  type Document,
} from "yaml";

/** A field of a table, as a page names it: by its name. */
export interface TableField {
  name: string;
  caption?: string;
  type?: string;
}

/** What a line of a page's file asks for. */
export interface Slot {
  /** `source` names a field of the table; `anchor` (after, before) names one the page has. */
  kind: "source" | "anchor";
  /** The card section the line is in; undefined in a list's repeater. */
  section?: string;
  repeater: boolean;
  /** The number of the base page an extension file extends. */
  extendsId?: number;
  /** The table a page of the app's own shows. */
  sourceTable?: string;
}

type Path = (string | number)[];

const KEYS = new Set(["source", "after", "before"]);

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
  const own = path[0] === "page";
  const root: Path = own ? ["page"] : [];
  const inner = own ? path.slice(1) : path;
  const key = inner.at(-1);
  if (typeof key !== "string" || !KEYS.has(key)) {
    return undefined;
  }
  const kind = key === "source" ? "source" : "anchor";
  const extendsId = document.get("extends");
  const sourceTable = document.getIn([...root, "source_table"]);
  const base = {
    kind,
    ...(typeof extendsId === "number" ? { extendsId } : {}),
    ...(typeof sourceTable === "string" ? { sourceTable } : {}),
  } as const;
  // layout.sections[n].fields[m].<key>
  if (
    inner.length === 6 &&
    inner[0] === "layout" &&
    inner[1] === "sections" &&
    inner[3] === "fields"
  ) {
    const name = document.getIn([
      ...root,
      "layout",
      "sections",
      inner[2],
      "name",
    ]);
    return {
      ...base,
      repeater: false,
      ...(typeof name === "string" ? { section: name } : {}),
    };
  }
  // layout.repeater.fields[m].<key>
  if (
    inner.length === 5 &&
    inner[0] === "layout" &&
    inner[1] === "repeater" &&
    inner[2] === "fields"
  ) {
    return { ...base, repeater: true };
  }
  return undefined;
}

/** The keys and list positions from the top of the document to the line, as far as there are. */
function pathAt(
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
        const end =
          value?.range?.[1] ??
          (candidate.key as { range?: number[] }).range?.[1];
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
    if (typeof item?.name === "string" && item.name !== "") {
      fields.push({
        name: item.name,
        ...(typeof item.caption === "string" ? { caption: item.caption } : {}),
        ...(typeof item.type === "string" ? { type: item.type } : {}),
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
  return asFields(
    (read(text) as { table?: { fields?: unknown } } | null)?.table?.fields,
  );
}

/** The fields a table extension adds, and the number of the table it extends. */
export function extensionFields(
  text: string,
): { table: number; fields: TableField[] } | undefined {
  const file = read(text) as {
    extends_table?: unknown;
    fields?: unknown;
  } | null;
  return typeof file?.extends_table === "number"
    ? { table: file.extends_table, fields: asFields(file.fields) }
    : undefined;
}

/** The fields a page shows. */
export interface PageLayout {
  sourceTable?: string;
  sections: { name: string; sources: string[] }[];
  repeater: string[];
}

const sources = (fields: unknown): string[] =>
  Array.isArray(fields)
    ? (fields as { source?: unknown }[]).flatMap((field) =>
        typeof field?.source === "string" ? [field.source] : [],
      )
    : [];

/** The sections and columns of a page definition or of a page extension. */
export function pageLayout(text: string): PageLayout {
  const file = read(text) as Record<string, unknown> | null;
  const page = (file && typeof file.page === "object" ? file.page : file) as {
    source_table?: unknown;
    layout?: { sections?: unknown; repeater?: { fields?: unknown } };
  } | null;
  const sections = Array.isArray(page?.layout?.sections)
    ? (page.layout.sections as { name?: unknown; fields?: unknown }[]).flatMap(
        (section) =>
          typeof section?.name === "string"
            ? [{ name: section.name, sources: sources(section.fields) }]
            : [],
      )
    : [];
  return {
    ...(typeof page?.source_table === "string"
      ? { sourceTable: page.source_table }
      : {}),
    sections,
    repeater: sources(page?.layout?.repeater?.fields),
  };
}
