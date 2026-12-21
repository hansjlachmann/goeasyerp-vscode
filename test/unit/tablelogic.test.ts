import { describe, expect, it } from 'vitest';
import { expand } from '../../src/snippets/snippets';
import {
  closedTypes,
  goType,
  recordField,
  registeredIn,
  registeredTypes,
  registerPlace,
  tableLogicSnippet,
} from '../../src/snippets/tablelogic';

describe('table logic snippets', () => {
  it('know the tables the base registers logic for', () => {
    const code =
      'func RegisterCustomerLogic(p0 any) {\n}\nfunc RegisterGLEntryLogic(p0 any) {\n}\n';
    expect(registeredTypes(code)).toEqual(['Customer', 'GLEntry']);
    expect(registeredIn('\tgtables.RegisterSalesHeaderLogic(x{})\n')).toEqual(['SalesHeader']);
  });

  it('leave out the tables the base closes to apps', () => {
    const audit = `var closedRecords = []string{
\t"APIToken", "User",
}

var apiClosedTables = append(slices.Clone(closedRecords),
\t"Theme")

var apiReadOnlyTables = []string{"Language"}
`;
    expect(closedTypes(audit)).toEqual(['APIToken', 'User', 'Theme']);
    expect(closedTypes('package x\n')).toEqual([]);
  });

  it('name tables and fields as the records do', () => {
    expect(goType('G_L_Entry')).toBe('GLEntry');
    expect(goType('MTA_Order_Group')).toBe('MTAOrderGroup');
    expect(recordField('mta_order_group_code')).toBe('Mta_order_group_code');
  });

  it("write the triggers with the app's fields first", () => {
    const table = {
      type: 'SalesHeader',
      name: 'Sales_Header',
      fields: ['No', 'Mta_order_group_code'],
    };
    const snippet = tableLogicSnippet(table, 'mta');
    expect(snippet.name).toBe('ge-tablelogic-SalesHeader');
    expect(snippet.register).toBe('gtables.RegisterSalesHeaderLogic(salesHeaderLogic{})');
    const text = expand(snippet.body);
    expect(text).toContain('type salesHeaderLogic struct{}');
    expect(text).toContain(
      'func (salesHeaderLogic) OnValidate_Mta_order_group_code(rec *gtables.SalesHeader) error {',
    );
    expect(text).toContain('// OnValidate_Mta_order_group_code runs when the field is changed');
    expect(text).not.toContain('$');
  });

  it('register the logic in Register, once', () => {
    const register = 'gtables.RegisterCustomerLogic(customerLogic{})';
    const source = 'package a\n\nfunc Register() {\n\tx()\n}\n';
    expect(registerPlace(source, register)).toBe(3);
    expect(registerPlace(source.replace('x()', register), register)).toBeUndefined();
    expect(registerPlace('package a\n', register)).toBeUndefined();
  });
});
