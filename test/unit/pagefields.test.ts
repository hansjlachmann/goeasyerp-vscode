import { describe, expect, it } from 'vitest';
import {
  actionNames,
  buttonNames,
  extensionFields,
  pageLayout,
  slotAt,
  tableFields,
} from '../../src/base/pagefields';

const EXTENSION = `extends: 21
layout:
  sections:
    - name: General
      fields:
        - source: lp_points
          after: credit_limit_lcy
        - source:
    - name: Loyalty
      after: Payments
      fields:
        - source: lp_tier
  repeater:
    fields:
      - source: lp_points
        before: name
actions:
  - name: Tiers
    after: Sales
    caption: x
`;

const ACTIONS = `extends: 21
actions:
  - name: Tiers
    in: Customer
    after: Ledger
  - name: Points
    in: [Sales, Reports]
    after: Reports
`;

const at = (text: string, find: string) => {
  const lines = text.split('\n');
  const index = lines.findIndex((line) => line.includes(find));
  expect(index, find).toBeGreaterThanOrEqual(0);
  return slotAt(text, index);
};

describe('a line of a page extension', () => {
  it('is a field of a section when it is a source', () => {
    expect(at(EXTENSION, 'source: lp_points\n'.trim())).toEqual({
      kind: 'source',
      section: 'General',
      repeater: false,
      extends: 21,
    });
  });

  it('is an anchor when it is after or before', () => {
    expect(at(EXTENSION, 'after: credit_limit_lcy')).toMatchObject({
      kind: 'anchor',
      section: 'General',
      repeater: false,
    });
    expect(at(EXTENSION, 'before: name')).toMatchObject({
      kind: 'anchor',
      repeater: true,
    });
  });

  it('knows the section of a field, also in a new section and without a value yet', () => {
    expect(at(EXTENSION, '- source:')?.kind).toBe('source');
    expect(at(EXTENSION, 'source: lp_tier')).toMatchObject({
      section: 'Loyalty',
    });
  });

  it('is a section or an action when it is after or before one', () => {
    expect(at(EXTENSION, 'after: Payments')).toMatchObject({ kind: 'section', extends: 21 });
    expect(at(EXTENSION, 'after: Sales')).toMatchObject({ kind: 'action' });
    expect(at(EXTENSION, 'after: Sales')).not.toHaveProperty('in');
  });

  it('knows the menu button an action goes into', () => {
    expect(at(ACTIONS, 'after: Ledger')).toMatchObject({ kind: 'action', in: ['Customer'] });
    expect(at(ACTIONS, 'in: Customer')).toMatchObject({ kind: 'button' });
    expect(at(ACTIONS, 'in: [Sales, Reports]')).toMatchObject({ kind: 'button' });
    expect(at(ACTIONS, 'after: Reports')).toMatchObject({
      kind: 'action',
      in: ['Sales', 'Reports'],
    });
  });

  it('is nothing at another key', () => {
    expect(at(EXTENSION, 'name: General')).toBeUndefined();
    expect(at(EXTENSION, 'extends: 21')).toBeUndefined();
    expect(at(EXTENSION, 'caption: x')).toBeUndefined();
    expect(at(ACTIONS, 'name: Tiers')).toBeUndefined();
  });
});

describe('a line of a page of the app', () => {
  const PAGE = `page:
  id: 50000
  source_table: lp_Group
  layout:
    sections:
      - name: General
        fields:
          - source: code
`;

  it('has the table of the page', () => {
    expect(at(PAGE, 'source: code')).toEqual({
      kind: 'source',
      section: 'General',
      repeater: false,
      sourceTable: 'lp_Group',
    });
  });
});

describe('the definitions of the base', () => {
  const TABLE = `table:
  id: 18
  name: "Customer"
  fields:
    - name: no
      no: 1
      type: types.Code
      caption: No.
    - name: name
      no: 2
`;

  it('give the fields of a table', () => {
    expect(tableFields(TABLE)).toEqual([
      { name: 'no', type: 'types.Code', caption: 'No.' },
      { name: 'name' },
    ]);
    expect(tableFields('not: a table')).toEqual([]);
    expect(tableFields('table: [')).toEqual([]);
  });

  it('give the fields an extension adds, and the table it extends', () => {
    expect(
      extensionFields('extends_table: 18\nfields:\n  - name: lp_points\n    caption: Points\n'),
    ).toEqual({
      table: 18,
      fields: [{ name: 'lp_points', caption: 'Points' }],
    });
    expect(extensionFields('extends_table: Customer\nfields:\n  - name: lp_points\n')).toEqual({
      table: 'Customer',
      fields: [{ name: 'lp_points' }],
    });
    expect(extensionFields('fields: []')).toBeUndefined();
  });

  it('know the page an extension extends by its name', () => {
    const text =
      'extends: Customer Card\nlayout:\n  sections:\n    - name: General\n      fields:\n        - source: x\n          after: y\n';
    expect(slotAt(text, 6)).toMatchObject({ kind: 'anchor', extends: 'Customer Card' });
  });

  const BUTTONS = `page:
  actions:
    - name: New
    - name: Customer
      items:
        - name: Ledger Entries
        - name: Reports
          items:
            - name: Statement
`;

  it('give the actions of a page, at the top or inside a menu button', () => {
    const { actions } = pageLayout(BUTTONS);
    expect(actionNames(actions)).toEqual(['New', 'Customer']);
    expect(actionNames(actions, ['Customer'])).toEqual(['Ledger Entries', 'Reports']);
    expect(actionNames(actions, ['Reports'])).toEqual(['Statement']); // found at any depth
    expect(actionNames(actions, ['Customer', 'Reports'])).toEqual(['Statement']); // by path
    expect(actionNames(actions, ['Nothing'])).toEqual([]);
    expect(buttonNames(actions)).toEqual(['Customer', 'Reports']);
  });

  it('give the fields a page has, by section and in its columns', () => {
    expect(pageLayout(EXTENSION)).toEqual({
      sections: [
        { name: 'General', sources: ['lp_points'] },
        { name: 'Loyalty', sources: ['lp_tier'] },
      ],
      repeater: ['lp_points'],
      actions: [{ name: 'Tiers', items: [] }],
    });
    const page =
      'page:\n  source_table: Customer\n  layout:\n    repeater:\n      fields:\n        - source: no\n';
    expect(pageLayout(page)).toEqual({
      sourceTable: 'Customer',
      sections: [],
      repeater: ['no'],
      actions: [],
    });
  });
});
