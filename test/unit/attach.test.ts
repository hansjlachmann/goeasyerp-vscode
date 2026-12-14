import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ZipFile } from 'yazl';
import {
  attachConfiguration,
  modulePath,
  serverFolder,
  unpackBuildSource,
} from '../../src/debug/attach';
import { ServerClient } from '../../src/server/client';

const BASE = 'github.com/hansjlachmann/goeasyerp';

async function zip(files: Record<string, string>): Promise<Buffer> {
  const archive = new ZipFile();
  for (const [name, content] of Object.entries(files)) {
    archive.addBuffer(Buffer.from(content), name);
  }
  archive.end();
  const chunks: Buffer[] = [];
  for await (const chunk of archive.outputStream) {
    chunks.push(chunk as Buffer);
  }
  return Buffer.concat(chunks);
}

describe('the debugger', () => {
  it("maps the build's source before the base, and the app last", () => {
    const configuration = attachConfiguration({
      port: 2346,
      app: { folder: '/app', module: 'myapp' },
      buildSource: '/storage/build-3',
      work: '/app/.goeasyerp/work',
      base: '/app/.goeasyerp/base/0.1.230',
    });

    expect(configuration).toMatchObject({ request: 'attach', mode: 'remote', port: 2346 });
    expect(configuration.substitutePath).toEqual([
      {
        from: join('/storage/build-3', BASE, 'backend/generated'),
        to: `${BASE}/backend/generated`,
      },
      {
        from: join('/storage/build-3', BASE, 'backend/installedapps'),
        to: `${BASE}/backend/installedapps`,
      },
      { from: '/app/.goeasyerp/work', to: BASE },
      { from: '/app/.goeasyerp/base/0.1.230', to: BASE },
      { from: '/app', to: 'myapp' },
    ]);
  });

  it("reads the app's module path and names a server's folder", () => {
    expect(modulePath('// an app\nmodule myapp\n\ngo 1.26\n')).toBe('myapp');
    expect(modulePath('go 1.26\n')).toBeUndefined();
    expect(serverFolder('http://localhost:8081')).toBe('localhost_8081');
  });

  it("keeps the newest build's source only", async () => {
    const folder = await mkdtemp(join(tmpdir(), 'goeasyerp-test-'));
    try {
      await unpackBuildSource(folder, 1, await zip({ 'a/old.go': 'package a' }));
      const target = await unpackBuildSource(folder, 2, await zip({ 'a/new.go': 'package a' }));

      expect(await readdir(folder)).toEqual(['build-2']);
      expect(await readFile(join(target, 'a/new.go'), 'utf8')).toBe('package a');
    } finally {
      await rm(folder, { recursive: true, force: true });
    }
  });

  it("downloads a build's source, and knows a build without a debugger", async () => {
    const content = Buffer.from([0x50, 0x4b, 0xff, 0x00, 0xfe]);
    const server = createServer((request, response) => {
      if (request.url === '/api/version') {
        response.end('{"version":"0.1.230","build":2,"debugger":true}');
      } else if (request.url === '/api/dev/builds/2/source') {
        response.end(content);
      } else {
        response.writeHead(404).end('{"success":false,"error":"not a debug build"}');
      }
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const client = new ServerClient(`http://127.0.0.1:${(server.address() as AddressInfo).port}`);
    try {
      expect(await client.version()).toEqual({ version: '0.1.230', build: 2, debugger: true });
      expect(await client.buildSource(2)).toEqual(content);
      expect(await client.buildSource(1)).toBeUndefined();
    } finally {
      server.close();
    }
  });
});
