import { randomBytes } from 'node:crypto';
import type { RunResult } from '../runner';

/** What the base's safety step says in the last line of its output. */
export interface CopyResult {
  ok: boolean;
  error?: string;
  summary?: {
    source_version: string;
    version: string;
    jobs_on_hold: number;
    users_deactivated: number;
    super_users: number;
  };
}

export function copyResult({ code, stdout, stderr }: RunResult): CopyResult {
  const last = stdout.trim().split('\n').at(-1) ?? '';
  let result: CopyResult | undefined;
  try {
    result = JSON.parse(last) as CopyResult;
  } catch {
    // the command did not get as far as answering
  }
  if (code === 0 && result?.ok === true) {
    return result;
  }
  const error = result?.error ?? (stderr.trim().split('\n').at(-1) || last);
  return { ok: false, error };
}

/** The base version a refused copy comes from, when that is why it was refused. */
export function copyVersion(error: string | undefined): string | undefined {
  return /comes from base version (\d+\.\d+\.\d+)/.exec(error ?? '')?.[1];
}

const DATABASE = 'openerp';
const OWNER = 'goeasyerp';

const psql = (sql: string) => [
  ...['exec', '-T', 'db', 'psql', '-v', 'ON_ERROR_STOP=1'],
  ...['-U', DATABASE, '-d', 'postgres', '-tAc', sql],
];

/** The Compose commands of the base's scripts/load-prod-copy.sh, in its order. */
export const copyCommands = {
  running: ['ps', '--status', 'running', '--services'],
  role: psql(`SELECT 1 FROM pg_roles WHERE rolname = '${OWNER}'`),
  stop: ['--profile', 'apps', 'stop', 'backend', 'builder'],
  temporary: () => `/tmp/prod-copy-${randomBytes(8).toString('hex')}.dump`,
  put: (dump: string, temporary: string) => ['cp', dump, `db:${temporary}`],
  replace: (temporary: string) => [
    psql(
      `SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '${DATABASE}' AND pid <> pg_backend_pid()`,
    ),
    ['exec', '-T', 'db', 'dropdb', '-U', DATABASE, '--if-exists', DATABASE],
    ['exec', '-T', 'db', 'createdb', '-U', DATABASE, '-O', OWNER, DATABASE],
    [
      ...['exec', '-T', 'db', 'pg_restore', '-U', OWNER, '-d', DATABASE],
      ...['--no-owner', '--no-privileges', '--exit-on-error', temporary],
    ],
  ],
  drop: (temporary: string) => ['exec', '-T', 'db', 'rm', '-f', temporary],
  prepare: (file: string, user: string, allowMismatch: boolean) => [
    ...['--profile', 'apps', 'run', '--rm', '--no-deps', '-T', '-e', 'JOB_QUEUE_ENABLED=false'],
    ...['backend', './api-server', 'prepare-dev-copy', '--source-file', file, '--loaded-by', user],
    '--json',
    ...(allowMismatch ? ['--allow-version-mismatch'] : []),
  ],
  start: ['--profile', 'apps', 'up', '-d'],
};
