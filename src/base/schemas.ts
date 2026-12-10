/** The JSON schemas of the base for the app's YAML files. */

export const SCHEMAS = [
  'application',
  'table',
  'page',
  'table-extension',
  'page-extension',
  'menu-extension',
  'translations',
] as const;

export type SchemaName = (typeof SCHEMAS)[number];

/**
 * The schema of a file of the app, by its path in the app's folder: the files the build reads,
 * the way it reads them. Other YAML files have none.
 */
export function schemaName(path: string): SchemaName | undefined {
  if (!path.endsWith('.yaml')) {
    return undefined;
  }
  const extension = path.endsWith('.extend.yaml');
  const parts = path.split('/');
  if (path === 'application.yaml') {
    return 'application';
  }
  if (extension && parts[0] === 'tables') {
    return 'table-extension';
  }
  if (extension && parts[0] === 'pages') {
    return 'page-extension';
  }
  if (extension && parts[0] === 'menus') {
    return 'menu-extension';
  }
  // an app's own tables and pages: a file directly in the folder, never an extension
  if (!extension && parts.length === 3 && parts[0] === 'custom') {
    return parts[1] === 'tables' ? 'table' : parts[1] === 'pages' ? 'page' : undefined;
  }
  if (parts.length === 3 && parts[0] === 'translations') {
    return 'translations';
  }
  return undefined;
}

const SCHEME = 'goeasyerp';

/** The address the YAML extension asks for a schema by; the version keeps its cache apart. */
export function schemaUri(version: string, name: SchemaName): string {
  return `${SCHEME}:/${version}/${name}.schema.json`;
}

export function parseSchemaUri(uri: string): { version: string; name: SchemaName } | undefined {
  const match = /^goeasyerp:\/(\d+\.\d+\.\d+)\/([a-z-]+)\.schema\.json$/.exec(uri);
  const name = SCHEMAS.find((candidate) => candidate === match?.[2]);
  return match && name ? { version: match[1], name } : undefined;
}

export const SCHEMA_SCHEME = SCHEME;
