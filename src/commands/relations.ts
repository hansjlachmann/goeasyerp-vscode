import * as vscode from 'vscode';
import { appDirectory, pathInApp } from '../app/application';
import { yamlText } from '../base/catalog';
import type { Catalogs } from '../base/catalogs';
import { ownTableName, relationSlot } from '../base/relations';
import { messages } from '../messages';
import type { BaseCommands } from './base';
import { fieldsOfTable, ownTables } from './tables';

const HEAD =
  /^[ \t]*(?:-[ \t]+)?(?:table|field|display_field|source|source_table|source_field):[ \t]*/;

/**
 * Names in a table relation and a calculated field: the tables, the base's and the app's own,
 * and the fields of the table that was chosen.
 */
export class TableRelations implements vscode.CompletionItemProvider {
  constructor(
    private readonly base: BaseCommands,
    private readonly catalogs: Catalogs,
  ) {}

  register(): vscode.Disposable[] {
    return [
      vscode.languages.registerCompletionItemProvider({ language: 'yaml', scheme: 'file' }, this),
    ];
  }

  async provideCompletionItems(
    document: vscode.TextDocument,
    position: vscode.Position,
  ): Promise<vscode.CompletionItem[]> {
    const workspace = await this.base.open();
    const line = document.lineAt(position.line).text;
    const head = HEAD.exec(line);
    if (!workspace || !head || position.character < head[0].length) {
      return [];
    }
    const path = pathInApp(workspace.app, document.uri.fsPath);
    const extension = path.startsWith('tables/') && path.endsWith('.extend.yaml');
    const own = path.startsWith('custom/tables/') && path.endsWith('.yaml');
    const slot = extension || own ? relationSlot(document.getText(), position.line) : undefined;
    if (!slot) {
      return [];
    }
    const start = head[0].length;
    const end =
      start +
      line
        .slice(start)
        .replace(/(?:^|\s+)#.*$/, '')
        .trimEnd().length;
    const range = {
      inserting: new vscode.Range(position.line, start, position.line, position.character),
      replacing: new vscode.Range(
        position.line,
        start,
        position.line,
        Math.max(end, position.character),
      ),
    };
    const item = (name: string, kind: vscode.CompletionItemKind, detail: string) => {
      const completion = new vscode.CompletionItem(name, kind);
      completion.insertText = yamlText(name);
      completion.filterText = `${name} ${name.replaceAll('_', ' ')}`;
      completion.detail = detail;
      completion.range = range;
      return completion;
    };
    const directory = appDirectory(workspace.app);

    if (slot.kind === 'field') {
      const fields = await fieldsOfTable(directory, this.catalogs, slot.table);
      return fields.map((field) =>
        item(
          field.name,
          vscode.CompletionItemKind.Field,
          [field.type, field.caption].filter(Boolean).join(' · '),
        ),
      );
    }
    const base = (await this.catalogs.get('table'))?.entries ?? [];
    const mine = (await ownTables(directory)).flatMap((text) => ownTableName(text) ?? []);
    return [
      ...base.map((table) =>
        item(table.name, vscode.CompletionItemKind.Reference, messages.tableDetail(table.id)),
      ),
      ...mine.map((name) => item(name, vscode.CompletionItemKind.Reference, messages.ownTable)),
    ];
  }
}
