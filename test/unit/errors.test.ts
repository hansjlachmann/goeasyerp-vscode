import { describe, expect, it } from 'vitest';
import { ERROR_FUNCTIONS, errorFrame, errorText, hasErrorFunctions } from '../../src/debug/errors';
import { DEFAULT_CONFIGURATION, readTarget } from '../../src/publish/config';

const BASE = 'github.com/hansjlachmann/goeasyerp/backend/foundation';
const frame = (name: string, id: number) => ({ id, name, line: id });

describe('a stop on an error', () => {
  it('finds the code that made it', () => {
    const stack = [
      frame(`${BASE}/debugbreak.raised`, 1),
      frame(`${BASE}/debugbreak.Error`, 2),
      frame(`${BASE}/errors.raised`, 3),
      frame('example.com/app.check', 4),
    ];
    expect(errorFrame(stack)?.id).toBe(4);
    expect(errorFrame([frame('example.com/app.check', 4)])).toBeUndefined();
    expect(errorFrame([])).toBeUndefined();
  });

  it('shows a text without its quotes', () => {
    expect(errorText('"Customer is blocked"')).toBe('Customer is blocked');
    expect(errorText('error(nil)')).toBe('error(nil)');
  });

  it('needs a newer base, and debugging', () => {
    expect(ERROR_FUNCTIONS).toHaveLength(2);
    expect(hasErrorFunctions('0.1.227')).toBe(false);
    expect(hasErrorFunctions('0.1.228')).toBe(true);
    const target = (extra: object) => readTarget({ ...DEFAULT_CONFIGURATION, ...extra });
    expect(target({ breakOnError: true }).breakOnError).toBe(false);
    expect(target({ debug: true, breakOnError: true }).breakOnError).toBe(true);
  });
});
