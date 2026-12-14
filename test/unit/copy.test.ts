import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { copyResult, copyVersion } from '../../src/container/copy';
import { Docker } from '../../src/container/docker';
import { ContainerManager } from '../../src/container/manager';
import { ContainerStore } from '../../src/container/store';
import type { Runner, RunResult } from '../../src/runner';

const ok: RunResult = { code: 0, stdout: '', stderr: '' };

describe("the safety step's answer", () => {
  it('is its last line', () => {
    const stdout = '✓ prepared\n{"ok":true,"summary":{"super_users":1}}\n';
    expect(copyResult({ ...ok, stdout })).toEqual({ ok: true, summary: { super_users: 1 } });
    const refused = 'Refused: no\n{"ok":false,"error":"no"}';
    expect(copyResult({ ...ok, code: 1, stdout: refused })).toEqual({ ok: false, error: 'no' });
    expect(copyResult({ code: 1, stdout: '', stderr: 'no engine\n' })).toEqual({
      ok: false,
      error: 'no engine',
    });
    expect(copyResult({ ...ok, stdout: 'no answer' }).ok).toBe(false);
  });

  it('names the version of a copy of another base', () => {
    const error = 'the copy comes from base version 0.1.225, this development container runs x';
    expect(copyVersion(error)).toBe('0.1.225');
    expect(copyVersion('the database has no company')).toBeUndefined();
  });
});

describe('loading a production copy', () => {
  let root: string;
  let store: ContainerStore;
  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'goeasyerp-test-'));
    store = new ContainerStore(join(root, 'containers'));
  });
  afterEach(() => rm(root, { recursive: true, force: true }));

  const setup = async (answer: (args: string) => Partial<RunResult>) => {
    const commands: string[] = [];
    const runner: Runner = (_command, args) => {
      const text = args.join(' ');
      commands.push(text);
      const usual = text.includes('ps --status') ? 'db\nbackend\n' : '';
      const role = text.includes('pg_roles') ? '1\n' : usual;
      return Promise.resolve({ ...ok, stdout: role, ...answer(text) });
    };
    const manager = new ContainerManager(store, new Docker(runner), () => Promise.resolve(''));
    const container = await manager.prepare('0.1.226', 8082);
    commands.length = 0;
    return { manager, container, commands };
  };

  it('does not start a server on a copy that was not made safe', async () => {
    const { manager, container, commands } = await setup((text) =>
      text.includes('pg_restore') ? { code: 1, stderr: 'broken dump' } : {},
    );

    await expect(manager.loadCopy(container, '/dumps/prod.dump')).rejects.toThrow('broken dump');

    const [kept] = await store.list();
    expect(kept?.unpreparedCopy).toBe(true);
    expect(commands.at(-1)).toContain('rm -f /tmp/prod-copy-');
    expect(commands.some((text) => text.includes(' up '))).toBe(false);
    await expect(manager.start(kept)).rejects.toThrow('not made safe');
    await expect(manager.restartServer(kept)).rejects.toThrow('not made safe');
    await expect(manager.upgrade(kept, '0.1.300')).rejects.toThrow('not made safe');
  });

  it('leaves the server stopped when the safety step refuses', async () => {
    const { manager, container, commands } = await setup((text) =>
      text.includes('prepare-dev-copy') ? { code: 1, stdout: '{"ok":false,"error":"no"}' } : {},
    );

    await manager.loadCopy(container, '/dumps/prod.dump');
    const result = await manager.prepareCopy(
      { ...container, unpreparedCopy: true },
      { file: 'prod.dump', user: 'dev' },
    );

    expect(result).toEqual({ ok: false, error: 'no' });
    expect((await store.list())[0]?.unpreparedCopy).toBe(true);
    expect(commands.some((text) => text.includes(' up '))).toBe(false);
  });

  it('changes nothing when the database does not run', async () => {
    const { manager, container, commands } = await setup((text) =>
      text.includes('ps --status') ? { stdout: '' } : {},
    );

    await expect(manager.loadCopy(container, '/dumps/prod.dump')).rejects.toThrow('not running');
    expect(commands).toHaveLength(1);
    expect((await store.list())[0]?.unpreparedCopy).toBeUndefined();
  });
});
