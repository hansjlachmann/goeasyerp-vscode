import { access } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { appDirectory } from '../app/application';
import type { Problem } from '../base/problems';
import { missingByFile, type MissingText } from '../base/texts';
import type { BaseWorkspace, SyncOptions, SyncResult } from '../base/workspace';
import { goEnvironment } from '../go/toolchain';
import { messages } from '../messages';
import type { Runner } from '../runner';
import { atLeast, TEXT_CHECK_FROM, TYPE_CHECK_FROM } from '../version';
import { readAudit, type Finding } from './audit';
import { goProblems, relativeToWorkspace } from './goOutput';
import { writePackage } from './package';

export interface CompileOptions extends Omit<SyncOptions, 'onOutput'> {
  /** Receives the output, line by line or in blocks of lines. */
  write: (text: string) => void;
  /** Called when the base is ready, before the app is built. */
  onBase?: (result: SyncResult) => Promise<void>;
}

export interface CompileResult {
  /** The package's path; undefined when the app has errors. */
  package: string | undefined;
  findings: Finding[];
  /** The texts the app lacks; they do not keep it from being published. */
  missingTexts: MissingText[];
  /** Go's errors, for those who run no problem matcher over the output. */
  goProblems: Problem[];
}

/**
 * Compiles the app on this computer, publishing nothing: merges the base if the definitions
 * changed, builds and vets the app, audits it and writes its package. Throws AppError for
 * errors of the merge.
 */
export function compile(
  workspace: BaseWorkspace,
  version: string,
  run: Runner,
  options: CompileOptions,
): Promise<CompileResult> {
  const { write, signal } = options;
  const { root } = workspace.app;
  const directory = appDirectory(workspace.app);

  // Nothing may merge while the app is built against the merged base.
  return workspace.exclusive(async () => {
    const base = await workspace.refresh(version, {
      ...options,
      onStep: (step) => write(messages.step[step]),
      onOutput: undefined,
    });
    await options.onBase?.(base);
    const { toolchain } = base;
    const go = (args: string[], cwd: string, env: NodeJS.ProcessEnv) =>
      run(join(toolchain.goroot, 'bin', 'go'), args, {
        cwd,
        env: goEnvironment(toolchain, process.env, env),
        signal,
      });

    let built = true;
    const problems: Problem[] = [];
    const hasCode = await exists(join(directory, 'go.mod'));
    if (hasCode) {
      for (const command of ['build', 'vet']) {
        write(`go ${command} ./...`);
        // The workspace's go.work joins the app and the merged base.
        const result = await go([command, './...'], directory, { GOWORK: '' });
        const output = `${result.stdout}${result.stderr}`.trim();
        if (output) {
          const shown = relativeToWorkspace(output, root, directory);
          problems.push(...goProblems(shown, root));
          write(shown);
        }
        if (result.code !== 0) {
          built = false;
          break; // vet would repeat the build's errors
        }
      }
    }

    // The audit reads the source, so it also reports on an app that does not build.
    write(messages.auditing);
    const audit = async (check: string[], env: NodeJS.ProcessEnv) => {
      const args = ['run', './cmd/app-audit', ...check, '-json', directory];
      const audited = await go(args, workspace.work, env);
      // 1: the app is refused; anything else is a failure of the audit itself.
      if (audited.code > 1 || !audited.stdout.trim().startsWith('[')) {
        throw new Error(`app-audit: ${audited.stderr.trim()}`);
      }
      return readAudit(audited.stdout, directory);
    };
    const { findings, notes } = await audit([], { GOWORK: 'off' });
    // As the server's build does: the names of the base the code uses, with Go's type
    // information. It needs code that compiles, merged into the base (the work copy's go.work).
    if (built && hasCode && atLeast(version, TYPE_CHECK_FROM)) {
      write(messages.typeChecking);
      const typed = await audit(['-typecheck'], { GOWORK: '' });
      findings.push(...typed.findings);
      notes.push(...typed.notes);
    }
    for (const finding of findings) {
      // Not written as "file:line:", which the Go problem matcher would report a second time.
      const place = `${relative(root, finding.file)}, line ${finding.line}`;
      write(
        `${finding.excepted ? messages.approved : messages.refused} ${place}: ${finding.message}`,
      );
    }
    notes.forEach(write);

    const missingTexts = await checkTexts(workspace, version, options);
    if (!built || findings.some((finding) => !finding.excepted)) {
      return { package: undefined, findings, missingTexts, goProblems: problems };
    }
    const path = await writePackage(root, directory);
    write(messages.packaged(relative(root, path)));
    return { package: path, findings, missingTexts, goProblems: problems };
  });
}

/** Lists the texts the app lacks. They are a warning, so a check that fails is one too. */
async function checkTexts(
  workspace: BaseWorkspace,
  version: string,
  { signal, write }: CompileOptions,
): Promise<MissingText[]> {
  if (!atLeast(version, TEXT_CHECK_FROM)) {
    return [];
  }
  write(messages.checkingTexts);
  try {
    const missing = (await workspace.checkTexts(version, { signal }))?.missing ?? [];
    for (const [file, texts] of missingByFile(missing)) {
      write(
        messages.textsMissing(
          file,
          texts.map((text) => text.key),
        ),
      );
    }
    return missing;
  } catch (error) {
    signal?.throwIfAborted();
    write(messages.textsUnchecked(error instanceof Error ? error.message : String(error)));
    return [];
  }
}

function exists(path: string): Promise<boolean> {
  return access(path).then(
    () => true,
    () => false,
  );
}
