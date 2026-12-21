import { describe, expect, it } from 'vitest';
import { BASE_APP_ID } from '../../src/app/application';
import { skipped } from '../../src/base/files';
import { minimumBaseVersion } from '../../src/base/gowork';

describe('files the base passes over', () => {
  it('reads extensions that end in .extend.yaml, also in subfolders', () => {
    expect(skipped('tables/18-customer.extend.yaml')).toBeUndefined();
    expect(skipped('pages/card/21.extend.yaml')).toBeUndefined();
    expect(skipped('menus/main.extend.yaml')).toBeUndefined();
  });

  it('names other YAML files in the extension folders', () => {
    expect(skipped('tables/Customers.ext.yaml')).toBe('notExtension');
    expect(skipped('pages/21.yaml')).toBe('notExtension');
    expect(skipped('menus/main.extend.yml')).toBe('notExtension');
  });

  it('reads only .yaml files directly in the folders of own objects', () => {
    expect(skipped('custom/tables/50000.yaml')).toBeUndefined();
    expect(skipped('custom/tables/50000-tier.yaml')).toBeUndefined();
    expect(skipped('custom/reports/50000-list.yaml')).toBeUndefined();
    expect(skipped('custom/reports/50000-list.yml')).toBe('notObject');
    expect(skipped('custom/tables/50000.yml')).toBe('notObject');
    expect(skipped('custom/pages/50000.extend.yaml')).toBe('notObject');
    expect(skipped('custom/tables/more/50000.yaml')).toBe('subfolder');
  });

  it('names a new object whose file does not start with its number', () => {
    expect(skipped('custom/tables/50000-loyalty-tier.yaml')).toBeUndefined();
    expect(skipped('custom/pages/50001.yaml')).toBeUndefined();
    expect(skipped('custom/tables/loyalty-tier.yaml')).toBe('unnumbered');
    expect(skipped('custom/pages/tiers-50001.yaml')).toBe('unnumbered');
    expect(skipped('custom/reports/list.yaml')).toBe('unnumbered');
  });

  it('leaves other files alone', () => {
    expect(skipped('tables/notes.md')).toBeUndefined();
    expect(skipped('application.yaml')).toBeUndefined();
    expect(skipped('translations/da-DK/app.yml')).toBeUndefined();
  });
});

describe('the oldest base version an app accepts', () => {
  const goMod = (version: string) => `require github.com/hansjlachmann/goeasyerp ${version}\n`;
  const manifest = (version: string) =>
    `application:\n  dependencies:\n    - id: ${BASE_APP_ID}\n      min_version: ${version}\n`;

  it('is the newer of go.mod and application.yaml', () => {
    expect(minimumBaseVersion(goMod('v0.1.220'), manifest('0.1.215'))).toBe('0.1.220');
    expect(minimumBaseVersion(goMod('v0.1.99'), manifest('0.1.215'))).toBe('0.1.215');
  });

  it('takes what can be read', () => {
    expect(minimumBaseVersion(goMod('v0.1.220'), 'application: [')).toBe('0.1.220');
    expect(minimumBaseVersion('', manifest('0.1.215'))).toBe('0.1.215');
    expect(minimumBaseVersion('', '')).toBeUndefined();
  });
});
