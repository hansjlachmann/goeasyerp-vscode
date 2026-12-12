import * as vscode from 'vscode';
import { pathInApp } from '../app/application';
import { isAmbiguous, referenceIn, yamlText } from '../base/catalog';
import type { Catalogs } from '../base/catalogs';
import { messages } from '../messages';
import { acceptsNames } from '../version';
import type { BaseCommands } from './base';

/**
 * Tables and pages of the base by name: where a file of the app names one by its number
 * (extends_table, extends, page_id) or by its name (source_table), the list of them is offered,
 * and a number shows the object's name on hover.
 */
export class ObjectReferences implements vscode.CompletionItemProvider, vscode.HoverProvider {
  constructor(
    private readonly base: BaseCommands,
    private readonly catalogs: Catalogs,
  ) {}

  register(): vscode.Disposable[] {
    const selector = { language: 'yaml', scheme: 'file' };
    return [
      vscode.languages.registerCompletionItemProvider(selector, this),
      vscode.languages.registerHoverProvider(selector, this),
    ];
  }

  async provideCompletionItems(
    document: vscode.TextDocument,
    position: vscode.Position,
  ): Promise<vscode.CompletionItem[]> {
    const found = await this.find(document, position.line);
    if (!found || position.character < found.reference.start) {
      return [];
    }
    const { reference, entries, names } = found;
    const typed = new vscode.Range(
      position.line,
      reference.start,
      position.line,
      position.character,
    );
    const whole = new vscode.Range(
      position.line,
      reference.start,
      position.line,
      Math.max(reference.end, position.character),
    );
    const detail = reference.kind === 'table' ? messages.tableDetail : messages.pageDetail;
    // On a base before names, say why the number is written.
    const numbersOnly = reference.named === true && !names;
    return entries.map((entry) => {
      const item = new vscode.CompletionItem(entry.name, vscode.CompletionItemKind.Reference);
      item.detail = numbersOnly ? messages.writesNumber(detail(entry.id)) : detail(entry.id);
      if (entry.description) {
        item.documentation = entry.description;
      }
      // Searched too: the name with spaces for its underscores, and the number ("18" finds the
      // Customer).
      item.filterText = `${entry.name} ${entry.name.replaceAll('_', ' ')} ${entry.id}`;
      // A name where the base reads it, unless two objects have it: then the number.
      const byName =
        reference.as === 'name' ||
        (reference.named === true && names && !isAmbiguous(entries, entry));
      item.insertText = byName ? yamlText(entry.name) : String(entry.id);
      item.range = { inserting: typed, replacing: whole };
      return item;
    });
  }

  async provideHover(
    document: vscode.TextDocument,
    position: vscode.Position,
  ): Promise<vscode.Hover | undefined> {
    const found = await this.find(document, position.line);
    if (!found || found.reference.as !== 'number') {
      return undefined;
    }
    const { reference, entries } = found;
    if (position.character < reference.start || position.character > reference.end) {
      return undefined;
    }
    const value = document.lineAt(position.line).text.slice(reference.start, reference.end);
    const entry = entries.find((candidate) => String(candidate.id) === value);
    if (!entry) {
      return undefined;
    }
    const hover = reference.kind === 'table' ? messages.tableHover : messages.pageHover;
    const text = new vscode.MarkdownString(hover(entry.name, entry.id));
    if (entry.description) {
      text.appendText(`\n\n${entry.description}`);
    }
    return new vscode.Hover(
      text,
      new vscode.Range(position.line, reference.start, position.line, reference.end),
    );
  }

  /** The reference on a line and the list it names, when there is one. */
  private async find(document: vscode.TextDocument, line: number) {
    const workspace = await this.base.open();
    if (!workspace) {
      return undefined;
    }
    const reference = referenceIn(
      pathInApp(workspace.app, document.uri.fsPath),
      document.lineAt(line).text,
    );
    if (!reference) {
      return undefined;
    }
    const list = await this.catalogs.get(reference.kind);
    return list
      ? { reference, entries: list.entries, names: acceptsNames(await workspace.lastVersion()) }
      : undefined;
  }
}
