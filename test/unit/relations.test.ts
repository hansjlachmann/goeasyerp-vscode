import { describe, expect, it } from 'vitest';
import { ownTableName, relationSlot } from '../../src/base/relations';

const EXTENSION = `extends_table: 18
fields:
  - name: lp_code
    type: types.Code
    table_relation:
      table: No_Series
      field: code
      display_field: description
      lookup_columns:
        - source: code
          width: 100
  - name: lp_total
    calc_formula: Sum
    source_table: CustomerLedgerEntry
    source_field: amount
    flow_filters:
      - field: open
        type: const
  - name: lp_no
    table_relation:
      conditions:
        - when: {field: lp_type, equal: 1}
          table: Item
          field: no
`;

/** The slot of the first line that holds the text. */
function at(text: string, needle: string) {
  return relationSlot(
    text,
    text.split('\n').findIndex((line) => line.includes(needle)),
  );
}

describe('a line of a table file', () => {
  it('names a table', () => {
    expect(at(EXTENSION, 'table: No_Series')).toEqual({ kind: 'table' });
    expect(at(EXTENSION, 'source_table:')).toEqual({ kind: 'table' });
    expect(at(EXTENSION, 'table: Item')).toEqual({ kind: 'table' });
  });

  it('names a field of the table the relation or calculation chose', () => {
    const series = { kind: 'field', table: 'No_Series' };
    expect(at(EXTENSION, 'field: code')).toEqual(series);
    expect(at(EXTENSION, 'display_field:')).toEqual(series);
    expect(at(EXTENSION, '- source: code')).toEqual(series);
    const entries = { kind: 'field', table: 'CustomerLedgerEntry' };
    expect(at(EXTENSION, 'source_field:')).toEqual(entries);
    expect(at(EXTENSION, '- field: open')).toEqual(entries);
    expect(at(EXTENSION, 'field: no')).toEqual({ kind: 'field', table: 'Item' });
  });

  it('names nothing elsewhere, or without a table', () => {
    expect(at(EXTENSION, 'name: lp_code')).toBeUndefined();
    expect(at(EXTENSION, 'when:')).toBeUndefined();
    const empty = 'fields:\n  - name: a\n    table_relation:\n      table: \n      field: \n';
    expect(relationSlot(empty, 3)).toEqual({ kind: 'table' });
    expect(relationSlot(empty, 4)).toBeUndefined();
  });

  it('is found in a table of the app too', () => {
    const own =
      'table:\n  name: LP_Group\n  fields:\n    - name: a\n      table_relation:\n        table: \n';
    expect(relationSlot(own, 5)).toEqual({ kind: 'table' });
    expect(ownTableName(own)).toBe('LP_Group');
    expect(ownTableName('fields: []')).toBeUndefined();
  });
});
