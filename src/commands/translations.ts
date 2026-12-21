import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { parse } from 'yaml';
import * as vscode from 'vscode';
import { appDirectory } from '../app/application';
import { Catalogs } from '../base/catalogs';
import { DEFINITION_FOLDERS, skipped } from '../base/files';
import {
  addTexts,
  neededTexts,
  translationKeys,
  type Definition,
  type NeededText,
  type Text,
  type TextFile,
} from '../base/translations';
import { asText, isCaption, missingByFile } from '../base/texts';
import { messages } from '../messages';
import type { BaseCommands } from './base';
import type { CompileCommands } from './compile';

/** English texts put in another language are marked, to be found and translated. */
const MARK = 'translate';
const ENGLISH = 'en-US';

/** Creates the app's translation files and adds the texts they miss. */
export class TranslationCommands {
  constructor(
    private readonly base: BaseCommands,
    private readonly compiler: CompileCommands,
    private readonly output: vscode.OutputChannel,
  ) {}

  register(): vscode.Disposable[] {
    return [
      vscode.commands.registerCommand('goeasyerp.updateTranslations', () =>
        this.update().catch((error: unknown) => {
          const reason = error instanceof Error ? error.message : String(error);
          void vscode.window.showErrorMessage(messages.failed(reason));
        }),
      ),
    ];
  }

  private async update(): Promise<void> {
    const workspace = await this.base.open();
    if (!workspace) {
      void vscode.window.showInformationMessage(messages.noApp);
      return;
    }
    const source = await workspace.source();
    if (!source) {
      void vscode.window.showInformationMessage(messages.translationsNeedBase);
      return;
    }
    await vscode.workspace.saveAll(false);
    const directory = appDirectory(workspace.app);
    const catalogs = new Catalogs(() => Promise.resolve(source));
    const { texts, broken } = neededTexts(
      await definitions(directory),
      {
        tables: (await catalogs.get('table'))?.entries ?? [],
        pages: (await catalogs.get('page'))?.entries ?? [],
      },
      await prefix(directory),
    );

    const languages = (await readdir(join(source, 'translations'), { withFileTypes: true }))
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort();
    let added = 0;
    const unused = new Set<string>();
    for (const language of languages) {
      const folder = join(directory, 'translations', language);
      await mkdir(folder, { recursive: true });
      // The base refuses a text it has already, and a text has one place in the app.
      const taken = new Set((await keysIn(join(source, 'translations', language))).keys);
      const own = await keysIn(folder);
      broken.push(...own.broken.map((name) => `translations/${language}/${name}`));
      for (const key of own.keys) {
        taken.add(key);
        if (isCaption(key) && !texts.some((text) => text.key.join('.') === key)) {
          unused.add(key);
        }
      }
      const missing = texts.filter((text) => !taken.has(text.key.join('.')));
      for (const [textFile, entries] of byFile(missing)) {
        const name = `${textFile}.yaml`;
        if (own.broken.includes(name)) {
          continue;
        }
        const file = `translations/${language}/${name}`;
        await this.write(directory, file, entries, language !== ENGLISH);
        added += entries.length;
      }
    }

    // The base knows the texts of reports, routines and messages too.
    let failed: string | undefined;
    if (broken.length === 0) {
      try {
        const version = (await workspace.lastVersion())!;
        const report = await this.checking(() =>
          workspace.exclusive(() => workspace.checkTexts(version)),
        );
        for (const [file, missing] of missingByFile(report?.missing ?? [])) {
          for (const english of [true, false]) {
            const entries = missing.filter(
              (text) => (text.language === ENGLISH && !text.translated) === english,
            );
            await this.write(directory, file, entries.map(asText), !english);
            added += entries.length;
          }
        }
        if (report) {
          [...unused]
            .filter((key) => !report.unused.includes(key))
            .forEach((key) => unused.delete(key));
        }
      } catch (error) {
        failed = error instanceof Error ? error.message : String(error);
      }
    }
    if (failed === undefined && broken.length === 0) {
      this.compiler.clearMissingTexts();
    }
    this.report(added, broken, [...unused].sort(), failed);
  }

  /** The first check after a download takes a while: it is compiled. */
  private checking<T>(task: () => Promise<T>): Thenable<T> {
    return vscode.window.withProgress(
      { location: vscode.ProgressLocation.Notification, title: messages.checkingTexts },
      task,
    );
  }

  /** Adds texts to a translation file of the app, marked when they are to be translated. */
  private async write(
    directory: string,
    file: string,
    texts: Text[],
    marked: boolean,
  ): Promise<void> {
    if (texts.length === 0) {
      return;
    }
    const path = join(directory, file);
    const content = await readFile(path, 'utf8').catch(() => '');
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, addTexts(content, texts, marked ? MARK : undefined));
    for (const { key } of texts) {
      this.output.appendLine(`${file}: ${key.join('.')}`);
    }
  }

  private report(
    added: number,
    broken: string[],
    unused: string[],
    failed: string | undefined,
  ): void {
    if (failed !== undefined) {
      this.output.appendLine(messages.translationsUnchecked(failed));
    }
    for (const file of broken) {
      this.output.appendLine(messages.translationsSkipped(file));
    }
    if (unused.length > 0) {
      this.output.appendLine(messages.translationsUnused(unused.join(', ')));
    }
    const text =
      broken.length > 0 || failed !== undefined
        ? messages.translationsIncomplete(added)
        : added > 0
          ? messages.translationsAdded(added)
          : messages.translationsUpToDate;
    this.output.appendLine(text);
    void vscode.window.showInformationMessage(text, messages.showOutput).then((choice) => {
      if (choice) {
        this.output.show();
      }
    });
  }
}

/** The definition files the base reads, with their content. */
async function definitions(directory: string): Promise<Definition[]> {
  const found: Definition[] = [];
  for (const folder of DEFINITION_FOLDERS) {
    const names = await readdir(join(directory, folder), { recursive: true }).catch(() => []);
    for (const name of names.sort()) {
      const path = `${folder}/${name.replaceAll('\\', '/')}`;
      if (path.endsWith('.yaml') && !skipped(path)) {
        found.push({ path, content: await readFile(join(directory, path), 'utf8') });
      }
    }
  }
  return found;
}

/** The keys of a language's folder, and the files of it that cannot be read as YAML. */
async function keysIn(folder: string): Promise<{ keys: string[]; broken: string[] }> {
  const keys: string[] = [];
  const broken: string[] = [];
  for (const name of await readdir(folder).catch(() => [])) {
    if (name.endsWith('.yaml')) {
      const found = translationKeys(await readFile(join(folder, name), 'utf8'));
      if (found) {
        keys.push(...found);
      } else {
        broken.push(name);
      }
    }
  }
  return { keys, broken };
}

function byFile(texts: NeededText[]): Map<TextFile, NeededText[]> {
  const files = new Map<TextFile, NeededText[]>();
  for (const text of texts) {
    files.set(text.file, [...(files.get(text.file) ?? []), text]);
  }
  return files;
}

async function prefix(directory: string): Promise<string> {
  try {
    const text = await readFile(join(directory, 'application.yaml'), 'utf8');
    const value = (parse(text) as { application?: { prefix?: unknown } }).application?.prefix;
    return typeof value === 'string' && /^[a-z0-9]+$/.test(value) ? value : 'app';
  } catch {
    return 'app';
  }
}
