import { LineCounter, parseDocument } from 'yaml';
import { pathAt, type Path } from './pagefields';

/**
 * What a line of a table file names: a table, or a field of a table. `table` is that table, as
 * the file writes it.
 */
export type RelationSlot = { kind: 'table' } | { kind: 'field'; table: string };

/**
 * The slot of a line in a table extension (the fields at the top) or a table of the app's own
 * (under "table:"): `table`, `field`, `display_field` and the lookup columns' `source` of a table
 * relation, and `source_table`, `source_field` and the flow filters' `field` of a calculated
 * field. The text may be unfinished; a line it cannot place answers undefined.
 */
export function relationSlot(text: string, line: number): RelationSlot | undefined {
  const counter = new LineCounter();
  const document = parseDocument(text, { lineCounter: counter });
  const lineOf = (offset: number) => counter.linePos(offset).line - 1;
  const path = pathAt(document, lineOf, line);
  if (!path) {
    return undefined;
  }
  const root = path[0] === 'table' ? 1 : 0;
  if (path[root] !== 'fields' || typeof path[root + 1] !== 'number') {
    return undefined;
  }
  const field = path.slice(0, root + 2);
  const inner = path.slice(root + 2);
  const of = (parent: Path, key: string): RelationSlot | undefined => {
    const table = document.getIn([...parent, key]);
    return typeof table === 'string' && table !== '' ? { kind: 'field', table } : undefined;
  };

  // a calculated field
  if (inner.length === 1 && inner[0] === 'source_table') {
    return { kind: 'table' };
  }
  if (inner.length === 1 && inner[0] === 'source_field') {
    return of(field, 'source_table');
  }
  if (inner.length === 3 && inner[0] === 'flow_filters' && inner[2] === 'field') {
    return of(field, 'source_table');
  }

  // a table relation, or one of its conditions, which are relations of their own
  if (inner[0] !== 'table_relation') {
    return undefined;
  }
  let depth = 1;
  while (inner[depth] === 'conditions' && typeof inner[depth + 1] === 'number') {
    depth += 2;
  }
  const relation = [...field, ...inner.slice(0, depth)];
  const rest = inner.slice(depth);
  if (rest.length === 1 && rest[0] === 'table') {
    return { kind: 'table' };
  }
  const column = rest.length === 3 && rest[0] === 'lookup_columns' && rest[2] === 'source';
  if (column || (rest.length === 1 && (rest[0] === 'field' || rest[0] === 'display_field'))) {
    return of(relation, 'table');
  }
  return undefined;
}

/** The name of a table definition of the app's own. */
export function ownTableName(text: string): string | undefined {
  const name = parseDocument(text).getIn(['table', 'name']);
  return typeof name === 'string' && name !== '' ? name : undefined;
}
