import { afterEach, describe, expect, it, vi } from 'vitest';
import { elapsed, TimedReport } from '../../src/publish/elapsed';

describe('the time a publish takes', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('is written as minutes and seconds', () => {
    expect(elapsed(0)).toBe('0:00');
    expect(elapsed(5_999)).toBe('0:05');
    expect(elapsed(141_000)).toBe('2:21');
  });

  it('runs from the first step, until stopped', () => {
    vi.useFakeTimers();
    const shown: string[] = [];
    const report = new TimedReport((message) => shown.push(message));
    report.report('Compiling');
    vi.advanceTimersByTime(2000);
    report.report('Publishing');
    report.stop();
    vi.advanceTimersByTime(5000);
    expect(shown).toEqual([
      'Compiling · 0:00',
      'Compiling · 0:01',
      'Compiling · 0:02',
      'Publishing · 0:02',
    ]);
  });
});
