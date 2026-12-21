import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import * as vscode from 'vscode';
import { appDirectory, pathInApp, type App } from '../app/application';
import {
  appCode,
  nextFree,
  readIdentity,
  unpairedReports,
  usedFieldNumbers,
  usedObjectNumbers,
  type ObjectType,
  type ReadText,
} from '../app/numbers';
import type { BaseWorkspace } from '../base/workspace';
import { messages } from '../messages';
import { GTABLES, missingImports, snippetsFor, type Context } from '../snippets/snippets';
import {
  generatedAt,
  readLogicTables,
  registeredIn,
  registerPlace,
  tableLogicSnippet,
  type LogicTable,
} from '../snippets/tablelogic';

const LOGIC_START = 'ge-t';
import { acceptsNames } from '../version';
import type { BaseCommands } from './base';

/** The text of a file, with the changes not saved yet. */
export const readOpen: ReadText = async (path) => {
  const open = vscode.workspace.textDocuments.find((document) => document.uri.fsPath === path);
  return open ? open.getText() : readFile(path, 'utf8');
};

/** Snippets filled with the app's prefix and numbers, and the next free numbers. */
export class EditingCommands implements vscode.CompletionItemProvider {
  private logic: { key: string; tables: LogicTable[] } | undefined;

  constructor(private readonly base: BaseCommands) {}

  register(): vscode.Disposable[] {
    return [
      vscode.languages.registerCompletionItemProvider(
        [
          { language: 'yaml', scheme: 'file' },
          { language: 'go', scheme: 'file' },
        ],
        this,
      ),
      vscode.commands.registerCommand('goeasyerp.nextObjectNo', () => this.insert('object')),
      vscode.commands.registerCommand('goeasyerp.nextFieldNo', () => this.insert('field')),
    ];
  }

  async provideCompletionItems(
    document: vscode.TextDocument,
    position: vscode.Position,
  ): Promise<vscode.CompletionList> {
    const none = new vscode.CompletionList([]);
    const workspace = await this.base.open();
    const app = workspace?.app;
    if (!workspace || !app) {
      return none;
    }
    const path = this.pathInApp(app, document);
    const snippets = snippetsFor(path, await workspace.lastVersion());
    if (snippets.length === 0) {
      return none;
    }
    const context = await this.context(workspace, path).catch(() => undefined);
    if (!context) {
      return none; // application.yaml cannot be read at the moment
    }
    const range = document.getWordRangeAtPosition(position, /[\w-]+/);
    const items = snippets.map((snippet) => {
      const item = new vscode.CompletionItem(snippet.name, vscode.CompletionItemKind.Snippet);
      const body = snippet.body(context);
      item.insertText = new vscode.SnippetString(body);
      item.detail = `GoEasyERP: ${snippet.description}`;
      item.range = range;
      const imports = missingImports(document.getText(), snippet.imports ?? []);
      if (imports) {
        const place = new vscode.Position(imports.line, 0);
        item.additionalTextEdits = [vscode.TextEdit.insert(place, imports.text)];
      }
      return item;
    });
    if (!path.endsWith('.go')) {
      return new vscode.CompletionList(items);
    }
    // A snippet for each table, offered once "ge-t" is typed: until then the list is asked again.
    const typed = range ? document.getText(range) : '';
    if (!LOGIC_START.startsWith(typed.slice(0, LOGIC_START.length))) {
      return new vscode.CompletionList(items);
    }
    if (typed.length < LOGIC_START.length) {
      return new vscode.CompletionList(items, true);
    }
    const logic = await this.tableLogic(workspace, document, context.prefix, range).catch(() => []);
    return new vscode.CompletionList([...items, ...logic]);
  }

  /** ge-tablelogic-<Table> for each table the app may add logic to and has none for yet. */
  private async tableLogic(
    workspace: BaseWorkspace,
    document: vscode.TextDocument,
    prefix: string,
    range: vscode.Range | undefined,
  ): Promise<vscode.CompletionItem[]> {
    const tables = await this.logicTables(workspace);
    const registered = new Set(registeredIn(await appCode(appDirectory(workspace.app), readOpen)));
    const source = document.getText();
    const imports = missingImports(source, [GTABLES]);
    return tables
      .filter((table) => !registered.has(table.type))
      .map((table) => {
        const snippet = tableLogicSnippet(table, prefix);
        const item = new vscode.CompletionItem(snippet.name, vscode.CompletionItemKind.Snippet);
        item.detail = messages.tableLogic(table.name);
        item.range = range;
        const edits: vscode.TextEdit[] = [];
        if (imports) {
          edits.push(vscode.TextEdit.insert(new vscode.Position(imports.line, 0), imports.text));
        }
        const line = registerPlace(source, snippet.register);
        let body = snippet.body;
        if (line === undefined) {
          body = `// Register it in Register: ${snippet.register}\n${body}`;
        } else {
          edits.push(
            vscode.TextEdit.insert(new vscode.Position(line, 0), `\t${snippet.register}\n`),
          );
        }
        item.insertText = new vscode.SnippetString(body);
        item.additionalTextEdits = edits;
        return item;
      });
  }

  /** The tables, read again when the work copy's table code was generated again. */
  private async logicTables(workspace: BaseWorkspace): Promise<LogicTable[]> {
    const at = await generatedAt(workspace.work);
    const source = await workspace.source();
    if (at === undefined || !source) {
      return [];
    }
    const key = `${workspace.work}:${at}`;
    if (this.logic?.key !== key) {
      this.logic = { key, tables: await readLogicTables(workspace.work, source) };
    }
    return this.logic.tables;
  }

  private pathInApp(app: App, document: vscode.TextDocument): string {
    return pathInApp(app, document.uri.fsPath);
  }

  private async identity(app: App) {
    return readIdentity(await readOpen(join(appDirectory(app), 'application.yaml')));
  }

  private async context(workspace: BaseWorkspace, path: string): Promise<Context> {
    const app = workspace.app;
    const directory = appDirectory(app);
    const { prefix, objects, fields } = await this.identity(app);
    const object = async (type: ObjectType) =>
      nextFree(objects, await usedObjectNumbers(directory, type, readOpen)) ?? 0;
    const { withoutLayout, withoutCode } = await unpairedReports(directory, readOpen);
    const report = await object('report');
    // the base wants a layout's number at the start of its file's name
    const named = /^custom\/reports\/(\d+)-/.exec(path)?.[1];
    return {
      prefix,
      table: await object('table'),
      page: await object('page'),
      report: withoutCode ?? report,
      layout: named ? Number(named) : (withoutLayout ?? report),
      routine: await object('codeunit'),
      field: nextFree(fields, await usedFieldNumbers(directory, readOpen)) ?? 0,
      names: acceptsNames(await workspace.lastVersion()),
    };
  }

  /** Inserts the next free number at each cursor. */
  private async insert(kind: 'object' | 'field'): Promise<void> {
    try {
      const app = (await this.base.open())?.app;
      const editor = vscode.window.activeTextEditor;
      if (!app || !editor) {
        void vscode.window.showInformationMessage(app ? messages.noEditor : messages.noApp);
        return;
      }
      const directory = appDirectory(app);
      const identity = await this.identity(app);
      let series = identity.fields;
      let used: number[];
      if (kind === 'field') {
        used = await usedFieldNumbers(directory, readOpen);
      } else {
        const type = await this.objectType(this.pathInApp(app, editor.document));
        if (!type) {
          return;
        }
        series = identity.objects;
        used = await usedObjectNumbers(directory, type, readOpen);
      }
      const numbers: number[] = [];
      for (let i = 0; i < editor.selections.length; i++) {
        const next = nextFree(series, [...used, ...numbers]);
        if (next === undefined) {
          throw new Error(messages.seriesFull);
        }
        numbers.push(next);
      }
      await editor.edit((edit) => {
        const inOrder = [...editor.selections].sort((a, b) => a.start.compareTo(b.start));
        inOrder.forEach((selection, i) => edit.replace(selection, String(numbers[i])));
      });
    } catch (error) {
      const text = error instanceof Error ? error.message : String(error);
      void vscode.window.showErrorMessage(messages.failed(text));
    }
  }

  /** The type the file's folder tells, else the one the developer picks. */
  private async objectType(path: string): Promise<ObjectType | undefined> {
    if (path.startsWith('custom/tables/')) {
      return 'table';
    }
    if (path.startsWith('custom/pages/')) {
      return 'page';
    }
    if (path.startsWith('custom/reports/')) {
      return 'report';
    }
    const picked = await vscode.window.showQuickPick(
      (['table', 'page', 'report', 'codeunit'] as const).map((type) => ({
        label: messages.objectType[type],
        type,
      })),
      { placeHolder: messages.pickObjectType },
    );
    return picked?.type;
  }
}
