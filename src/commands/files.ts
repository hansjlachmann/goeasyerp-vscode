import { readdir } from 'node:fs/promises';
import { join } from 'node:path';
import * as vscode from 'vscode';
import { appDirectory, pathInApp, type App } from '../app/application';
import { DEFINITION_FOLDERS, skipped } from '../base/files';
import { messages } from '../messages';
import type { BaseCommands } from './base';

/** Warns in the Problems panel about definition files the base passes over. */
export class SkippedFiles implements vscode.Disposable {
  private readonly diagnostics = vscode.languages.createDiagnosticCollection('goeasyerp-files');
  private watcher: vscode.FileSystemWatcher | undefined;

  constructor(private readonly base: BaseCommands) {}

  register(): vscode.Disposable[] {
    void this.start();
    return [this];
  }

  dispose(): void {
    this.watcher?.dispose();
    this.diagnostics.dispose();
  }

  private async start(): Promise<void> {
    const workspace = await this.base.open();
    if (!workspace) {
      return;
    }
    const { app } = workspace;
    // Folders too: renaming or removing one says nothing about the files in it.
    this.watcher = vscode.workspace.createFileSystemWatcher(
      new vscode.RelativePattern(appDirectory(app), '**'),
    );
    const check = (uri: vscode.Uri) => {
      // not .goeasyerp, where a merge writes thousands of files
      if (/^(tables|pages|menus|custom)(\/|$)/.test(pathInApp(app, uri.fsPath))) {
        void this.check(app);
      }
    };
    this.watcher.onDidCreate(check);
    this.watcher.onDidDelete(check);
    await this.check(app);
  }

  private async check(app: App): Promise<void> {
    const found: [vscode.Uri, vscode.Diagnostic[]][] = [];
    for (const folder of DEFINITION_FOLDERS) {
      const directory = join(appDirectory(app), folder);
      const names = await readdir(directory, { recursive: true }).catch(() => []);
      for (const name of names) {
        const reason = skipped(`${folder}/${name.replaceAll('\\', '/')}`);
        if (!reason) {
          continue;
        }
        const diagnostic = new vscode.Diagnostic(
          new vscode.Range(0, 0, 0, 0),
          messages.skippedFile[reason],
          vscode.DiagnosticSeverity.Warning,
        );
        diagnostic.source = 'GoEasyERP';
        found.push([vscode.Uri.file(join(directory, name)), [diagnostic]]);
      }
    }
    this.diagnostics.clear();
    this.diagnostics.set(found);
  }
}
