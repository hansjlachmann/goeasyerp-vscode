import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parse } from 'yaml';
import { BASE_APP_ID } from '../app/application';
import { compareVersions, isVersion } from '../version';

export const BASE_MODULE = 'github.com/hansjlachmann/goeasyerp';
const MARKER = '// Written by the GoEasyERP extension.';

/** The base version an app's go.mod requires. */
export function requiredBaseVersion(goMod: string): string | undefined {
  const pattern = new RegExp(
    `^\\s*(?:require\\s+)?${BASE_MODULE.replaceAll('.', '\\.')}\\s+(v\\S+)`,
    'm',
  );
  return pattern.exec(goMod)?.[1];
}

/**
 * The oldest base version the app accepts: the newer of what its go.mod requires and the
 * min_version of its dependency on the base in application.yaml.
 */
export function minimumBaseVersion(goMod: string, manifest: string): string | undefined {
  let minimum: unknown;
  try {
    const file = parse(manifest) as {
      application?: { dependencies?: { id?: unknown; min_version?: unknown }[] };
    } | null;
    minimum = file?.application?.dependencies?.find((d) => d?.id === BASE_APP_ID)?.min_version;
  } catch {
    // being edited: go.mod alone says
  }
  return [requiredBaseVersion(goMod)?.slice(1), minimum]
    .filter((version): version is string => typeof version === 'string' && isVersion(version))
    .sort(compareVersions)
    .at(-1);
}

/** The go.work of an app's workspace: the app and the merged base. */
export function goWork(
  appFolder: string,
  workFolder: string,
  goLine: string,
  required: string,
): string {
  const use = (folder: string) => (folder === '.' ? '.' : `./${folder}`);
  return `${MARKER} Do not commit it.
go ${goLine}

use (
\t${use(appFolder)}
\t${use(workFolder)}
)

replace ${BASE_MODULE} ${required} => ${use(workFolder)}
`;
}

/** Writes go.work, unless the folder has one the developer made. Answers whether it changed. */
export async function writeGoWork(root: string, content: string): Promise<boolean> {
  const file = join(root, 'go.work');
  const old = await readFile(file, 'utf8').catch(() => undefined);
  if (old === content) {
    return false;
  }
  if (old !== undefined && !old.startsWith(MARKER)) {
    throw new Error(`${file} was not written by this extension. Remove or rename it.`);
  }
  await writeFile(file, content);
  return true;
}
