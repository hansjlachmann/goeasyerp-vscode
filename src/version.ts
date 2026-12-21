/** The oldest base release with the development endpoint. */
export const MIN_BASE_VERSION = '0.1.194';

/** The first base release in which an extension names the table or page it extends by name. */
export const NAMES_FROM = '0.1.219';

/** The first base release that lists the texts an app lacks. */
export const TEXT_CHECK_FROM = '0.1.229';

/** The first base release in which an app can have routines. */
export const ROUTINES_FROM = '0.1.232';

/** The first base release in which an app can have printed reports and page triggers. */
export const REPORTS_FROM = '0.1.233';

/** The first base release whose build checks an app's Go code against the names it may use. */
export const TYPE_CHECK_FROM = '0.1.238';

/** Whether a base version is the given one or newer; false when it is not known. */
export function atLeast(version: string | undefined, from: string): boolean {
  return version !== undefined && isVersion(version) && compareVersions(version, from) >= 0;
}

/** Whether a base version reads a table or page extension's object by name; false when unknown. */
export function acceptsNames(version: string | undefined): boolean {
  return atLeast(version, NAMES_FROM);
}

const VERSION = /^(\d+)\.(\d+)\.(\d+)$/;

export function isVersion(text: string): boolean {
  return VERSION.test(text);
}

/** Negative when a is older than b, 0 when equal, positive when newer. */
export function compareVersions(a: string, b: string): number {
  const left = parts(a);
  const right = parts(b);
  return left[0] - right[0] || left[1] - right[1] || left[2] - right[2];
}

function parts(version: string): [number, number, number] {
  const match = VERSION.exec(version);
  if (!match) {
    throw new Error(`Not a version: ${version}`);
  }
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}
