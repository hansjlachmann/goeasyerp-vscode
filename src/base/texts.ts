/** The texts an app lacks, as the base's own check lists them. */
import type { Text } from './translations';

export interface MissingText {
  /** The translation file it belongs in, from the app's folder: translations/da-DK/reports.yaml. */
  file: string;
  language: string;
  key: string;
  /** A text to start with: the app's in another language, else made from the definition's name. */
  suggestion: string;
  /** Whether the suggestion is the app's text in another language. */
  translated: boolean;
}

export interface TextReport {
  missing: MissingText[];
  /** The keys that no definition uses. */
  unused: string[];
}

interface Report {
  missing?: { language?: string; key?: string; file?: string; why?: string; suggestion?: string }[];
  unused?: { key?: string }[];
}

/** Reads the output of `extmerge --check-texts --json`; undefined when the check did not run. */
export function readTextReport(output: string): TextReport | undefined {
  if (!output.trimStart().startsWith('[')) {
    return undefined;
  }
  const reports = JSON.parse(output) as Report[];
  const all = reports.flatMap((report) => report.missing ?? []);
  // a report's title starts as its name, not as the word "Title"
  const names = new Map(all.map(({ key, suggestion }) => [key, suggestion]));
  const start = (key: string, suggestion = '') =>
    (suggestion === 'TITLE' && names.get(key.replace(/\.texts\.TITLE$/, '.caption'))) ||
    sentence(suggestion);
  return {
    missing: all.flatMap(({ language, key, file, why, suggestion }) =>
      language && key && file && /^translations\/[\w-]+\/[\w-]+\.yaml$/.test(file)
        ? [
            {
              file,
              language,
              key,
              suggestion: start(key, suggestion),
              translated: why?.startsWith('the app has it in ') ?? false,
            },
          ]
        : [],
    ),
    unused: reports.flatMap((report) => report.unused ?? []).flatMap(({ key }) => key ?? []),
  };
}

/** A text made from a key in capitals reads as one: "NO TIER" → "No tier". */
function sentence(text: string): string {
  return /^[A-Z][A-Z0-9 ]+$/.test(text) ? text[0] + text.slice(1).toLowerCase() : text;
}

/** The missing texts of each translation file. */
export function missingByFile(missing: MissingText[]): Map<string, MissingText[]> {
  const files = new Map<string, MissingText[]>();
  for (const text of missing) {
    files.set(text.file, [...(files.get(text.file) ?? []), text]);
  }
  return files;
}

/** A missing text as the translation files take it. */
export function asText({ key, suggestion }: MissingText): Text {
  return { key: key.split('.'), text: suggestion };
}

/** Whether a key is a caption of the definitions; the app's code reads the others. */
export function isCaption(key: string): boolean {
  return /^(tables|pages|common)\./.test(key);
}
