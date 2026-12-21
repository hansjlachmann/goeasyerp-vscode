import { describe, expect, it } from 'vitest';
import { asText, isCaption, missingByFile, readTextReport } from '../../src/base/texts';

const missing = (language: string, key: string, why: string, suggestion: string) => ({
  language,
  key,
  file: `translations/${language}/reports.yaml`,
  why,
  suggestion,
});

describe("the base's list of missing texts", () => {
  const output = JSON.stringify([
    {
      app: 'Loyalty',
      missing: [
        missing('da-DK', 'reports.50000.texts.NO_TIER', 'text NO_TIER of the layout', 'NO TIER'),
        missing('da-DK', 'reports.50000.caption', 'printed report 50000', 'Loyalty List'),
        missing('da-DK', 'reports.50000.texts.TITLE', 'text TITLE', 'TITLE'),
        missing('da-DK', 'reports.50001.texts.TITLE', 'text TITLE', 'TITLE'),
        missing('en-US', 'messages.HI', 'the app has it in da-DK', 'Hej'),
      ],
      unused: [{ language: 'da-DK', key: 'tables.x.caption', file: 'tables.yaml' }],
    },
  ]);

  it('is read, with a text to start from', () => {
    const report = readTextReport(output)!;
    expect(report.unused).toEqual(['tables.x.caption']);
    expect(report.missing.map(({ suggestion }) => suggestion)).toEqual([
      'No tier',
      'Loyalty List',
      'Loyalty List',
      'Title',
      'Hej',
    ]);
    expect(report.missing.map(({ translated }) => translated)).toEqual([
      false,
      false,
      false,
      false,
      true,
    ]);
    expect(asText(report.missing[0])).toEqual({
      key: ['reports', '50000', 'texts', 'NO_TIER'],
      text: 'No tier',
    });
    expect([...missingByFile(report.missing).keys()]).toEqual([
      'translations/da-DK/reports.yaml',
      'translations/en-US/reports.yaml',
    ]);
  });

  it('takes nothing outside the translation files', () => {
    const text = { ...missing('da-DK', 'a.b', '', 'x'), file: 'translations/../go.yaml' };
    expect(readTextReport(JSON.stringify([{ missing: [text] }]))!.missing).toEqual([]);
  });

  it('is none when the check did not run', () => {
    expect(readTextReport('')).toBeUndefined();
    expect(readTextReport('Error: no')).toBeUndefined();
    expect(readTextReport('[{"app":"A","missing":[],"unused":[]}]')).toEqual({
      missing: [],
      unused: [],
    });
  });

  it('tells captions from the texts the code reads', () => {
    expect(isCaption('common.menu.list')).toBe(true);
    expect(isCaption('reports.50000.caption')).toBe(false);
    expect(isCaption('messages.HI')).toBe(false);
  });
});
