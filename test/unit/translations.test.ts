import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import {
  addTexts,
  neededTexts,
  translationKey,
  translationKeys,
} from '../../src/base/translations';

const BASE = {
  tables: [{ id: 18, name: 'Customer' }],
  pages: [{ id: 21, name: 'Customer Card' }],
};

const keys = (definitions: Record<string, string>) =>
  Object.fromEntries(
    neededTexts(
      Object.entries(definitions).map(([path, content]) => ({ path, content })),
      BASE,
      'lp',
    ).texts.map((text) => [text.key.join('.'), text.text]),
  );

describe('the texts an app needs', () => {
  it('makes keys as the base does', () => {
    expect(translationKey('Sales & Receivables Setup')).toBe('sales_receivables_setup');
    expect(translationKey('Send Test E-mail')).toBe('send_test_e_mail');
  });

  it('takes the fields an extension adds, by the number or name of the table', () => {
    const fields =
      'fields:\n  - name: lp_BlockedCredit\n  - name: lp_points\n    caption: Points\n';
    const expected = {
      'tables.customer.fields.lp_BlockedCredit': 'Blocked Credit',
      'tables.customer.fields.lp_points': 'Points',
    };
    expect(keys({ 'tables/a.extend.yaml': `extends_table: 18\n${fields}` })).toEqual(expected);
    expect(keys({ 'tables/a.extend.yaml': `extends_table: Customer\n${fields}` })).toEqual(
      expected,
    );
  });

  it('takes own tables with their option values', () => {
    const table =
      'table:\n  name: LP_Tier\n  fields:\n    - name: status\n      options: [" ", On Hold]\n';
    expect(keys({ 'custom/tables/a.yaml': table })).toEqual({
      'tables.lp_tier.caption': 'Tier',
      'tables.lp_tier.fields.status': 'Status',
      'tables.lp_tier.options.status.on_hold': 'On Hold',
    });
  });

  it('takes pages, sections, actions and menu entries', () => {
    expect(
      keys({
        'custom/pages/a.yaml': 'page:\n  name: LP Tiers\n  caption: Loyalty Tiers\n',
        'pages/21.extend.yaml':
          'extends: 21\nlayout:\n  sections:\n    - name: Loyalty\n      fields:\n        - source: lp_points\n          caption: Balance\nactions:\n  - name: Loyalty Card\n    items:\n      - name: Add Points\n',
        'menus/a.extend.yaml': 'items:\n  - name: Loyalty Tiers\n',
      }),
    ).toEqual({
      'pages.lp_tiers.caption': 'Loyalty Tiers',
      'common.sections.loyalty': 'Loyalty',
      'common.actions.loyalty_card': 'Loyalty Card',
      'common.actions.add_points': 'Add Points',
      'pages.customer_card.fields.lp_points': 'Balance',
      'common.menu.loyalty_tiers': 'Loyalty Tiers',
    });
  });

  it('names a file that is not valid YAML', () => {
    const result = neededTexts([{ path: 'menus/a.extend.yaml', content: 'items: [' }], BASE, 'lp');
    expect(result).toEqual({ texts: [], broken: ['menus/a.extend.yaml'] });
  });
});

describe('translation files', () => {
  const texts = [{ key: ['tables', 'customer', 'fields', 'lp_points'], text: 'Points' }];

  it('creates a file', () => {
    expect(addTexts('', texts)).toBe(
      'tables:\n  customer:\n    fields:\n      lp_points: "Points"\n',
    );
  });

  it('adds to a file, keeping its texts and comments', () => {
    const old = '# mine\ntables:\n  customer:\n    fields:\n      lp_name: "Navn" # ok\n';
    const written = addTexts(old, texts, 'translate');
    expect(written).toContain('# mine');
    expect(written).toContain('lp_name: "Navn" # ok');
    expect(written).toContain('lp_points: "Points" # translate');
  });

  it('never changes a text, and fills an empty key', () => {
    const old = 'tables:\n  customer:\n    fields:\n      lp_points: Poeng\n';
    expect(parse(addTexts(old, texts))).toEqual(parse(old));
    expect(parse(addTexts('tables:\n', texts))).toEqual(parse(addTexts('', texts)));
  });

  it('finds a number used as a key, with quotes or without', () => {
    const text = [{ key: ['reports', '50000', 'texts', 'TITLE'], text: 'List' }];
    const written = { reports: { 50000: { caption: 'A', texts: { TITLE: 'List' } } } };
    for (const number of ['50000', '"50000"']) {
      expect(parse(addTexts(`reports:\n  ${number}:\n    caption: A\n`, text))).toEqual(written);
    }
    expect(addTexts('', text)).toContain('"50000":');
  });

  it('reads the keys of a file', () => {
    expect(translationKeys('tables:\n  customer:\n    caption: Customer\n')).toEqual([
      'tables.customer.caption',
    ]);
    expect(translationKeys('a: [')).toBeUndefined();
  });
});
