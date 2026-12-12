/** Which of an app's definition files the base reads; it passes over the others silently. */

const EXTENSION_FOLDERS = ['tables', 'pages', 'menus'];
const OBJECT_FOLDERS = ['custom/tables', 'custom/pages'];

/** The folders of an app that hold definitions. */
export const DEFINITION_FOLDERS = [...EXTENSION_FOLDERS, ...OBJECT_FOLDERS];

/** Why the base passes over a file: the wrong name for its folder, or too deep in it. */
export type Skipped = 'notExtension' | 'notObject' | 'subfolder';

/** For a file's path in the app's folder; undefined when it is read, or is not a definition. */
export function skipped(path: string): Skipped | undefined {
  if (!/\.ya?ml$/i.test(path)) {
    return undefined;
  }
  const parts = path.split('/');
  if (parts.length > 1 && EXTENSION_FOLDERS.includes(parts[0])) {
    // extension files are read from subfolders too
    return path.endsWith('.extend.yaml') ? undefined : 'notExtension';
  }
  if (parts.length > 2 && OBJECT_FOLDERS.includes(`${parts[0]}/${parts[1]}`)) {
    if (parts.length > 3) {
      return 'subfolder';
    }
    return path.endsWith('.yaml') && !path.endsWith('.extend.yaml') ? undefined : 'notObject';
  }
  return undefined;
}
