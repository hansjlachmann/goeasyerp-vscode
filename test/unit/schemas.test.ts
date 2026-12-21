import { describe, expect, it } from 'vitest';
import { parseSchemaUri, schemaName, schemaUri } from '../../src/base/schemas';

describe('the schema of a file of the app', () => {
  it('is the one of the kind of file the build reads', () => {
    expect(schemaName('application.yaml')).toBe('application');
    expect(schemaName('tables/18-customer.extend.yaml')).toBe('table-extension');
    expect(schemaName('tables/sub/folder/x.extend.yaml')).toBe('table-extension');
    expect(schemaName('pages/21-card.extend.yaml')).toBe('page-extension');
    expect(schemaName('menus/admin.extend.yaml')).toBe('menu-extension');
    expect(schemaName('custom/tables/50000-group.yaml')).toBe('table');
    expect(schemaName('custom/pages/50000-groups.yaml')).toBe('page');
    expect(schemaName('custom/reports/50000-list.yaml')).toBe('report-layout');
    expect(schemaName('translations/en-US/tables.yaml')).toBe('translations');
  });

  it('is none for files the build does not read as such', () => {
    expect(schemaName('tables/mytable.yaml')).toBeUndefined();
    expect(schemaName('custom/tables/50000-group.extend.yaml')).toBeUndefined();
    expect(schemaName('custom/tables/sub/x.yaml')).toBeUndefined();
    expect(schemaName('custom/codeunits/x.yaml')).toBeUndefined();
    expect(schemaName('translations/x.yaml')).toBeUndefined();
    expect(schemaName('sub/application.yaml')).toBeUndefined();
    expect(schemaName('.goeasyerp/work/application.yaml')).toBeUndefined();
    expect(schemaName('.outside')).toBeUndefined();
    expect(schemaName('README.md')).toBeUndefined();
  });
});

describe('the address of a schema', () => {
  it('names the version and the schema, and reads back', () => {
    const uri = schemaUri('0.1.214', 'page-extension');
    expect(uri).toBe('goeasyerp:/0.1.214/page-extension.schema.json');
    expect(parseSchemaUri(uri)).toEqual({ version: '0.1.214', name: 'page-extension' });
  });

  it('is refused when it is anything else', () => {
    expect(parseSchemaUri('goeasyerp:/0.1.214/../x.schema.json')).toBeUndefined();
    expect(parseSchemaUri('goeasyerp:/0.1.214/secrets.schema.json')).toBeUndefined();
    expect(parseSchemaUri('file:///etc/passwd')).toBeUndefined();
  });
});
