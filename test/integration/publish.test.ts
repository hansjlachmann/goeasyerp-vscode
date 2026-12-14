/**
 * F5's code path against a real development container: compiles the base's test app, publishes
 * it, and checks that the server runs the build. It takes several minutes: Docker, the network
 * and the first build of a new container.
 */
import { randomBytes } from 'node:crypto';
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { findApp } from '../../src/app/application';
import { writeApp } from '../../src/app/template';
import { BaseWorkspace } from '../../src/base/workspace';
import { compile } from '../../src/build/compile';
import { buildPackage } from '../../src/build/package';
import { Docker } from '../../src/container/docker';
import { ContainerManager, FIRST_USER } from '../../src/container/manager';
import { findFreePort } from '../../src/container/ports';
import { ContainerStore, type Container } from '../../src/container/store';
import { GoToolchains } from '../../src/go/toolchain';
import { publishPackage, unpublishApp } from '../../src/publish/build';
import { Session } from '../../src/publish/session';
import { run } from '../../src/runner';
import { AuditRefused, ServerClient } from '../../src/server/client';
import { attachConfiguration, modulePath, unpackBuildSource } from '../../src/debug/attach';
import { ERROR_FUNCTIONS, hasErrorFunctions } from '../../src/debug/errors';
import { compareVersions } from '../../src/version';
import { Dap } from './dap';
import { TESTED_BASE_VERSION } from './version';

const version = process.env.BASE_VERSION ?? TESTED_BASE_VERSION;
const password = `Pw-${randomBytes(16).toString('hex')}`;
const APP_ID = '0f72f6dc-d125-44df-90c1-e61420d854fe';

describe(`publishing to a development container of base ${version}`, () => {
  let temporary: string;
  let manager: ContainerManager;
  let container: Container;
  let workspace: BaseWorkspace;
  let client: ServerClient;
  let session: Session;
  let app: string;
  const steps: string[] = [];
  const follow = {
    onLog: (text: string) => process.stdout.write(text),
    onStep: (step: string) => steps.push(step),
  };

  const compiled = async () => {
    const lines: string[] = [];
    const result = await compile(workspace, version, run, { write: (text) => lines.push(text) });
    expect(result.package, lines.join('\n')).toBeDefined();
    return readFile(result.package!);
  };

  beforeAll(async () => {
    temporary = await mkdtemp(join(tmpdir(), 'goeasyerp-publish-'));
    manager = new ContainerManager(
      new ContainerStore(join(temporary, 'containers')),
      new Docker(run),
    );
    container = await manager.prepare(version, await findFreePort(18180));
    await manager.start(container);
    await manager.createFirstUser(container, password);
    client = new ServerClient(`http://127.0.0.1:${container.port}`);
    session = new Session(client, FIRST_USER, 'main', {
      stored: () => Promise.resolve(password),
      ask: () => Promise.resolve(undefined),
      keep: () => Promise.resolve(),
    });
    await session.login();

    // The base's test app, from the base's source of this version
    const toolchains = new GoToolchains(join(temporary, 'go'), run);
    const scratch = join(temporary, 'source');
    await writeApp(scratch, {
      name: 'Source',
      publisher: 'Tests',
      contact: 'https://example.com',
      prefix: 'src',
      baseVersion: version,
      series: { from: 60000, to: 60099 },
    });
    const first = new BaseWorkspace((await findApp(scratch))!, toolchains, run);
    await first.sync(version);
    app = join(temporary, 'app');
    await cp(join(scratch, '.goeasyerp/base', version, 'testdata/apps/loyalty-points'), app, {
      recursive: true,
    });
    workspace = new BaseWorkspace((await findApp(app))!, toolchains, run);
  }, 15 * 60_000);

  afterAll(async () => {
    for (const left of await manager.store.list()) {
      await manager.remove(left);
    }
    await rm(temporary, { recursive: true, force: true });
  });

  it("publishes the base's test app", async () => {
    const build = await publishPackage(session, client, await compiled(), follow);
    expect((await client.version()).build).toBe(build);
    expect(steps.length).toBeGreaterThan(2);
  });

  it('attaches the debugger and stops at a breakpoint in the base', async () => {
    // Up to 0.1.226 the server ignores the switch: every development build is a debug build.
    if (compareVersions(version, '0.1.226') > 0) {
      const plain = await publishPackage(session, client, await compiled(), follow);
      expect((await client.version()).debugger).toBeUndefined();
      expect(await session.request((c) => c.buildSource(plain))).toBeUndefined();
      await publishPackage(session, client, await compiled(), { ...follow, debug: true });
    }
    const running = await client.version();
    expect(running.debugger).toBe(true);
    const zip = await session.request((c) => c.buildSource(running.build));
    const buildSource = await unpackBuildSource(join(temporary, 'debug'), running.build, zip!);
    const base = (await workspace.source())!;
    const port = (await manager.debugPort(container))!;
    const configuration = attachConfiguration({
      port,
      app: { folder: app, module: modulePath(await readFile(join(app, 'go.mod'), 'utf8'))! },
      buildSource,
      work: workspace.work,
      base,
    });

    const server = join(workspace.work, 'backend/api/server.go');
    const handler = (await readFile(server, 'utf8')).split('\n');
    const inHandler = handler.findIndex((line) => line.includes('s.app.Get("/api/version"')) + 2;
    const code = (await readFile(join(app, 'loyalty.go'), 'utf8')).split('\n');
    const inApp = code.findIndex((line) => line.includes('+= pointsPerInvoice')) + 1;

    const dap = await Dap.open(port);
    try {
      await dap.request('initialize', { adapterID: 'go' });
      await dap.request('attach', configuration);
      const set = async (path: string, line: number) => {
        const answer = await dap.request('setBreakpoints', {
          source: { path },
          breakpoints: [{ line }],
        });
        return (answer.body!.breakpoints as { verified: boolean }[])[0];
      };
      expect(await set(join(app, 'loyalty.go'), inApp)).toMatchObject({ verified: true });
      expect(await set(server, inHandler)).toMatchObject({ verified: true });
      if (hasErrorFunctions(version)) {
        const hooks = await dap.request('setFunctionBreakpoints', {
          breakpoints: ERROR_FUNCTIONS.map((name) => ({ name })),
        });
        expect(hooks.body!.breakpoints).toMatchObject([{ verified: true }, { verified: true }]);
      }
      await dap.request('configurationDone');

      const answer = client.version();
      const stopped = await dap.next((m) => m.event === 'stopped');
      const threadId = stopped.body!.threadId as number;
      const stack = await dap.request('stackTrace', { threadId, levels: 1 });
      expect(stack.body!.stackFrames).toMatchObject([{ source: { path: server } }]);
      await dap.request('setBreakpoints', { source: { path: server }, breakpoints: [] });
      await dap.request('continue', { threadId });
      await answer;
      await dap.request('disconnect', { terminateDebuggee: false });
    } finally {
      dap.close();
    }
    expect((await client.version()).build).toBe(running.build);
  });

  it('publishes a change of the code', async () => {
    const file = join(app, 'loyalty.go');
    const code = await readFile(file, 'utf8');
    await writeFile(file, code.replace('pointsPerInvoice = 10', 'pointsPerInvoice = 20'));
    const zip = await compiled();
    const started = Date.now();
    const build = await publishPackage(session, client, zip, follow);
    console.log(`a change of the code was live in ${Math.round((Date.now() - started) / 1000)} s`);
    expect((await client.version()).build).toBe(build);
  });

  it("gets the server's audit findings", async () => {
    await writeFile(
      join(app, 'spy.go'),
      'package loyaltypoints\n\nimport "os"\n\nvar _ = os.Args\n',
    );
    const error = await publishPackage(session, client, await buildPackage(app), follow).catch(
      (e: unknown) => e,
    );
    expect(error).toBeInstanceOf(AuditRefused);
    expect((error as AuditRefused).findings).toContainEqual(
      expect.objectContaining({ file: 'spy.go', line: 3 }),
    );
    await rm(join(app, 'spy.go'));
  });

  it('unpublishes it', async () => {
    const build = await unpublishApp(session, client, APP_ID, follow);
    expect((await client.version()).build).toBe(build);
  });

  // Its own database is the dump: the steps and the answers are the same for production's.
  it('loads a copy of a database, made safe', async () => {
    const dump = join(temporary, 'copy.dump');
    const folder = manager.store.folder(container.project);
    const docker = new Docker(run);
    const inside = '/tmp/test.dump';
    await docker.compose(folder, container.project, [
      ...['exec', '-T', 'db', 'pg_dump', '-Fc', '-U', 'openerp', '-f', inside, 'openerp'],
    ]);
    await docker.compose(folder, container.project, ['cp', `db:${inside}`, dump]);

    await manager.loadCopy(container, dump);
    const result = await manager.prepareCopy(
      { ...container, unpreparedCopy: true },
      { file: 'copy.dump', user: 'tests' },
    );

    expect(result, result.error).toMatchObject({ ok: true, summary: { source_version: version } });
    expect(result.summary!.super_users).toBeGreaterThan(0);
    client = new ServerClient(`http://127.0.0.1:${container.port}`);
    await client.login(FIRST_USER, password, 'main');
    expect((await manager.store.list())[0]?.unpreparedCopy).toBeUndefined();
  });
});
