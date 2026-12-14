import { appendFile, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { DEBUG_PORT } from '../debug/attach';
import { ServerClient, ServerError } from '../server/client';
import { waitForServer } from '../server/wait';
import { compareVersions } from '../version';
import { copyCommands, copyResult, type CopyResult } from './copy';
import { COMPOSE_FILES, type ContainerState, type Docker } from './docker';
import { newEnvFile, readEnvValue } from './env';
import { findFreePort } from './ports';
import { projectName, type Container, type ContainerStore } from './store';

export const FIRST_USER = 'ADMIN';
const FIRST_USER_NAME = 'Administrator';

// A first start makes the tables and the demo data, which takes 1-3 minutes.
const START_TIMEOUT = 10 * 60_000;

export interface Progress {
  signal?: AbortSignal;
  onOutput?: (text: string) => void;
}

export type Download = (url: string, signal?: AbortSignal) => Promise<string>;

export const download: Download = async (url, signal) => {
  const response = await fetch(url, { signal });
  if (!response.ok) {
    throw new Error(`${url}: HTTP ${response.status}`);
  }
  return response.text();
};

export function composeFileUrl(version: string, file: string): string {
  return `https://raw.githubusercontent.com/hansjlachmann/goeasyerp/v${version}/${file}`;
}

/** The address the extension itself calls: the port is published on 127.0.0.1 only. */
function localClient(container: Container): ServerClient {
  return new ServerClient(`http://127.0.0.1:${container.port}`);
}

export class ContainerManager {
  constructor(
    readonly store: ContainerStore,
    private readonly docker: Docker,
    private readonly fetchFile: Download = download,
  ) {}

  /** Writes the files of a new container. Nothing runs yet. */
  async prepare(version: string, port: number, signal?: AbortSignal): Promise<Container> {
    const files: Record<string, string> = {};
    for (const file of COMPOSE_FILES) {
      files[file] = await this.fetchFile(composeFileUrl(version, file), signal);
    }
    files['.env'] = newEnvFile(port);

    // A new password would not open the database of a volume that is left over.
    const taken = (await this.store.list()).map((container) => container.project);
    let project = projectName(version, taken);
    while (await this.docker.hasVolumes(project)) {
      taken.push(project);
      project = projectName(version, taken);
    }

    const container: Container = { project, version, port, userCreated: false };
    await this.store.create(container, files);
    return container;
  }

  /** The port the container's debugger is published on, when its .env says one. */
  async debugPort(container: Container): Promise<number | undefined> {
    const env = await readFile(join(this.store.folder(container.project), '.env'), 'utf8');
    const port = Number(readEnvValue(env, 'GOEASYERP_DEBUG_PORT'));
    return port > 0 ? port : undefined;
  }

  /** Gives a container its own debugger port, so that two can run at the same time. */
  private async ensureDebugPort(container: Container): Promise<void> {
    if (await this.debugPort(container)) {
      return;
    }
    const containers = await this.store.list();
    const taken = await Promise.all(containers.map((each) => this.debugPort(each)));
    const port = await findFreePort(DEBUG_PORT, [
      ...containers.map((each) => each.port),
      ...taken.filter((each) => each !== undefined),
    ]);
    const file = join(this.store.folder(container.project), '.env');
    const env = await readFile(file, 'utf8');
    const separator = env === '' || env.endsWith('\n') ? '' : '\n';
    await appendFile(file, `${separator}GOEASYERP_DEBUG_PORT=${port}\n`);
  }

  /**
   * Replaces a running container's database with a production dump. The server is stopped and
   * stays so: prepareCopy makes the copy safe and starts it.
   */
  async loadCopy(container: Container, dump: string, progress: Progress = {}): Promise<void> {
    const running = await this.answer(container, copyCommands.running);
    if (!running.split('\n').includes('db')) {
      throw new Error(`The database of ${container.project} is not running: start the container`);
    }
    if ((await this.answer(container, copyCommands.role)) !== '1') {
      throw new Error(`${container.project} has not started completely yet: start it once`);
    }
    await this.compose(container, copyCommands.stop, progress);
    const temporary = copyCommands.temporary();
    try {
      await this.compose(container, copyCommands.put(dump, temporary), progress);
      // From here on the database is production's, or half of it, until prepareCopy is done.
      await this.store.save({ ...container, unpreparedCopy: true });
      for (const command of copyCommands.replace(temporary)) {
        await this.compose(container, command, progress);
      }
    } finally {
      // real data: not left behind, also when cancelled
      await this.compose(container, copyCommands.drop(temporary), {}).catch(() => undefined);
    }
  }

  /** The base's safety step on a loaded copy; the server is started only when it succeeds. */
  async prepareCopy(
    container: Container,
    options: { file: string; user: string; allowMismatch?: boolean },
    progress: Progress = {},
  ): Promise<CopyResult> {
    const command = copyCommands.prepare(
      options.file,
      options.user,
      options.allowMismatch === true,
    );
    const folder = this.store.folder(container.project);
    const result = copyResult(
      await this.docker.composeResult(folder, container.project, command, progress),
    );
    if (result.ok) {
      const prepared = { ...container };
      delete prepared.unpreparedCopy;
      await this.store.save(prepared);
      await this.compose(prepared, copyCommands.start, progress);
      await this.compose(prepared, ['restart', 'web'], progress);
      await this.waitForVersion(prepared, progress);
    }
    return result;
  }

  private async answer(container: Container, command: string[]): Promise<string> {
    const folder = this.store.folder(container.project);
    const result = await this.docker.composeResult(folder, container.project, command);
    return result.stdout.trim();
  }

  private refuseUnprepared(container: Container): void {
    if (container.unpreparedCopy) {
      throw new Error(
        `${container.project} holds a production copy that was not made safe, so its server is not started. Run Load Production Copy again, or remove the container.`,
      );
    }
  }

  /** Restarts the server, which a debugger may have left stopped. */
  async restartServer(container: Container, progress: Progress = {}): Promise<void> {
    this.refuseUnprepared(container);
    await this.compose(container, ['restart', 'backend'], progress);
    await this.waitForVersion(container, progress);
  }

  /** Starts a container and waits until its server answers. */
  async start(container: Container, progress: Progress = {}): Promise<void> {
    this.refuseUnprepared(container);
    await this.ensureDebugPort(container);
    await this.compose(container, ['up', '-d'], progress);
    await this.waitForVersion(container, progress);
  }

  private async waitForVersion(container: Container, progress: Progress): Promise<void> {
    const server = await waitForServer(localClient(container), {
      signal: progress.signal,
      timeout: START_TIMEOUT,
    });
    // Whatever else might answer on the port must not get the setup token.
    if (server.version !== container.version) {
      throw new Error(
        `Port ${container.port} answers with version ${server.version}, not ${container.version}`,
      );
    }
  }

  /**
   * Moves a container to a newer version of the base, with its database and its secrets: the
   * compose files of the version replace the old ones, and the images of the version are started.
   * The server upgrades the database itself. Whatever fails before the files are written leaves
   * the container as it was; later, starting it again goes on with the new version.
   */
  async upgrade(
    container: Container,
    version: string,
    progress: Progress = {},
  ): Promise<Container> {
    if (compareVersions(version, container.version) <= 0) {
      throw new Error(`${version} is not newer than ${container.version}`);
    }
    this.refuseUnprepared(container);
    const files: Record<string, string> = {};
    for (const file of COMPOSE_FILES) {
      files[file] = await this.fetchFile(composeFileUrl(version, file), progress.signal);
    }
    await this.store.replaceFiles(container.project, files);
    const upgraded = { ...container, version };
    await this.store.save(upgraded);
    await this.ensureDebugPort(upgraded);
    await this.compose(upgraded, ['up', '-d'], progress);
    // The web server found the old server's address when it started, and the new server may have
    // another: it must look again, or it keeps answering 502.
    await this.compose(upgraded, ['restart', 'web'], progress);
    await this.waitForVersion(upgraded, progress);
    return upgraded;
  }

  async stop(container: Container, progress: Progress = {}): Promise<void> {
    await this.compose(container, ['stop'], progress);
  }

  /** Removes the container with its database, and its folder. */
  async remove(container: Container, progress: Progress = {}): Promise<void> {
    await this.compose(container, ['down', '--volumes', '--remove-orphans'], progress);
    await this.store.delete(container.project);
  }

  /**
   * Makes the first user of a running container, with the setup token of its .env file.
   * Answers false when the container has a user already, for example one made in the browser.
   */
  async createFirstUser(container: Container, password: string): Promise<boolean> {
    const env = await readFile(join(this.store.folder(container.project), '.env'), 'utf8');
    let created = true;
    try {
      await localClient(container).createFirstUser({
        user_id: FIRST_USER,
        user_name: FIRST_USER_NAME,
        password,
        setup_token: readEnvValue(env, 'SETUP_TOKEN') ?? '',
      });
    } catch (error) {
      if (!(error instanceof ServerError) || error.status !== 403) {
        throw error;
      }
      created = false;
    }
    await this.store.save({ ...container, userCreated: true });
    return created;
  }

  async states(): Promise<{ container: Container; state: ContainerState }[]> {
    const states = await this.docker.projectStates();
    return (await this.store.list()).map((container) => ({
      container,
      state: states.get(container.project) ?? 'absent',
    }));
  }

  private compose(container: Container, command: string[], progress: Progress): Promise<void> {
    const folder = this.store.folder(container.project);
    return this.docker.compose(folder, container.project, command, progress);
  }
}
