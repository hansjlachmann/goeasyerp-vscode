import { BASE_MODULE } from '../base/gowork';
import { compareVersions } from '../version';

const HOOKS = `${BASE_MODULE}/backend/foundation/debugbreak.`;
const ERRORS = `${BASE_MODULE}/backend/foundation/errors.`;

/** The functions the base calls when an error is made, and when one reaches the user. */
export const ERROR_FUNCTIONS = [`${HOOKS}raised`, `${HOOKS}reported`];

/** Whether a base has them: the releases after 0.1.227. */
export function hasErrorFunctions(version: string): boolean {
  return compareVersions(version, '0.1.227') > 0;
}

export interface Frame {
  id: number;
  name: string;
  line: number;
  source?: { path?: string };
}

/** For a stop in one of them: the frame of the code that made the error. */
export function errorFrame(stack: Frame[]): Frame | undefined {
  if (!ERROR_FUNCTIONS.includes(stack[0]?.name ?? '')) {
    return undefined;
  }
  return stack.find(({ name }) => !name.startsWith(HOOKS) && !name.startsWith(ERRORS));
}

/** The debugger shows a text in quotes. */
export function errorText(result: string): string {
  return /^"([\s\S]*)"$/.exec(result)?.[1] ?? result;
}
