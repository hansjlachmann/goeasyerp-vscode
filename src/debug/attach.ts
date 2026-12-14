import { mkdir, readdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { BASE_MODULE } from '../base/gowork';
import { unzip } from '../go/unzip';

/** The port a development container publishes its debugger on, unless its .env says another. */
export const DEBUG_PORT = 2345;

export interface AttachOptions {
  port: number;
  /** The app's folder and the module path of its go.mod. */
  app: { folder: string; module: string };
  /** The source the build has and no one else: generated tables and the apps' wiring. */
  buildSource: string;
  /** The merged base, which go-to-definition opens, and the downloaded one. */
  work: string;
  base: string;
}

/** The configuration with which the Go extension attaches to the server's debugger. */
export function attachConfiguration(options: AttachOptions) {
  const generated = ['backend/generated', 'backend/installedapps'].map((folder) => ({
    from: join(options.buildSource, BASE_MODULE, folder),
    to: `${BASE_MODULE}/${folder}`,
  }));
  return {
    type: 'go',
    request: 'attach',
    mode: 'remote',
    name: 'GoEasyERP',
    host: '127.0.0.1',
    port: options.port,
    // The first match wins, in both directions. The app comes last: its folder may hold
    // the base's two.
    substitutePath: [
      ...generated,
      { from: options.work, to: BASE_MODULE },
      { from: options.base, to: BASE_MODULE },
      { from: options.app.folder, to: options.app.module },
    ],
  };
}

export function modulePath(goMod: string): string | undefined {
  return /^module\s+"?([^\s"]+)/m.exec(goMod)?.[1];
}

/** A folder name for a server's address. */
export function serverFolder(server: string): string {
  return new URL(server).host.replace(/[^a-zA-Z0-9.-]/g, '_');
}

/** Unpacks a build's source into <folder>/build-<no> and removes the older builds'. */
export async function unpackBuildSource(folder: string, no: number, zip: Buffer): Promise<string> {
  const name = `build-${no}`;
  await mkdir(folder, { recursive: true });
  for (const old of await readdir(folder)) {
    await rm(join(folder, old), { recursive: true, force: true });
  }
  const target = join(folder, name);
  const archive = join(folder, `${name}.zip`);
  await writeFile(archive, zip);
  await mkdir(target);
  await unzip(archive, target);
  await rm(archive);
  return target;
}
