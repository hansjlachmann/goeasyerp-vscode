import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import * as vscode from 'vscode';
import { appDirectory, pathInApp } from '../app/application';
import type { Catalogs } from '../base/catalogs';
import { entryFor, sameName, yamlText, type Entry } from '../base/catalog';
import {
  actionNames,
  buttonNames,
  extensionFields,
  pageLayout,
  slotAt,
  tableFields,
  type Slot,
  type TableField,
} from '../base/pagefields';
import type { BaseCommands } from './base';
import { readOpen } from './editing';

const HEAD = /^[ \t]*(?:-[ \t]+)?(?:source|after|before|in):[ \t]*/;

/**
 * The fields, sections and buttons of a page. In a page's file of the app, `source:` offers the
 * fields of the page's table, the base's and those the app added. `after:` and `before:` offer
 * the fields the page has in that section or in the list's columns, the sections, or the actions
 * (those of a menu button after its `in:`), and `in:` offers the menu buttons.
 */
export class PageFields implements vscode.CompletionItemProvider {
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
    const head = HEAD.exec(document.lineAt(position.line).text);
    if (!workspace || !head || position.character < head[0].length) {
      return [];
    }
    const path = pathInApp(workspace.app, document.uri.fsPath);
    const own = path.startsWith('custom/pages/');
    if (
      !path.endsWith('.yaml') ||
      !(own || (path.startsWith('pages/') && path.endsWith('.extend.yaml')))
    ) {
      return [];
    }
    const text = document.getText();
    const slot = slotAt(text, position.line);
    if (!slot) {
      return [];
    }
    const names = slot.kind === 'section' || slot.kind === 'action' || slot.kind === 'button';
    const fields = await this.fields(appDirectory(workspace.app), slot, text);
    const line = document.lineAt(position.line).text;
    const end = head[0].length + /^[^\s#]*/.exec(line.slice(head[0].length))![0].length;
    const range = {
      inserting: new vscode.Range(position.line, head[0].length, position.line, position.character),
      replacing: new vscode.Range(
        position.line,
        head[0].length,
        position.line,
        Math.max(end, position.character),
      ),
    };
    return fields.map((field) => {
      const item = new vscode.CompletionItem(
        field.name,
        names ? vscode.CompletionItemKind.Reference : vscode.CompletionItemKind.Field,
      );
      if (names) {
        item.insertText = yamlText(field.name);
      }
      const detail = [field.type, field.caption].filter(Boolean).join(' · ');
      if (detail) {
        item.detail = detail;
      }
      item.range = range;
      return item;
    });
  }

  private async fields(directory: string, slot: Slot, text: string): Promise<TableField[]> {
    const own = pageLayout(text);
    const pages = slot.extends !== undefined ? await this.catalogs.get('page') : undefined;
    const page =
      pages && slot.extends !== undefined ? entryFor(pages.entries, slot.extends) : undefined;
    const base = page?.file
      ? pageLayout(await readFile(page.file, 'utf8').catch(() => ''))
      : undefined;

    const named = (list: string[]) => [...new Set(list)].map((name) => ({ name }));
    if (slot.kind === 'section') {
      return named([...(base?.sections ?? []), ...own.sections].map((section) => section.name));
    }
    if (slot.kind === 'action') {
      return named([
        ...actionNames(base?.actions ?? [], slot.in),
        ...actionNames(own.actions, slot.in),
      ]);
    }
    if (slot.kind === 'button') {
      return named([...buttonNames(base?.actions ?? []), ...buttonNames(own.actions)]);
    }

    if (slot.kind === 'anchor') {
      const present = (layout: typeof own) =>
        slot.repeater
          ? layout.repeater
          : (layout.sections.find((section) => section.name === slot.section)?.sources ?? []);
      return [...new Set([...present(base ?? own), ...present(own)])].map((name) => ({ name }));
    }

    const tableName = slot.sourceTable ?? base?.sourceTable;
    if (!tableName) {
      return [];
    }
    const tables = await this.catalogs.get('table');
    const table = tables?.entries.find((entry) => entry.name === tableName);
    const fields: TableField[] = [];
    if (table?.file) {
      fields.push(...tableFields(await readFile(table.file, 'utf8').catch(() => '')));
      fields.push(...(await this.addedFields(directory, table)));
    } else {
      fields.push(...(await this.ownTable(directory, tableName)));
    }
    return fields;
  }

  /** The fields the app's table extensions add to a base table. */
  private async addedFields(directory: string, table: Entry): Promise<TableField[]> {
    const fields: TableField[] = [];
    for (const file of await yamlFiles(join(directory, 'tables'))) {
      const extension = extensionFields(await readOpen(file).catch(() => ''));
      const reference = extension?.table;
      if (
        reference !== undefined &&
        (typeof reference === 'number' ? reference === table.id : sameName(reference, table.name))
      ) {
        fields.push(...(extension?.fields ?? []));
      }
    }
    return fields;
  }

  /** The fields of a table of the app's own, found by its name. */
  private async ownTable(directory: string, name: string): Promise<TableField[]> {
    for (const file of await yamlFiles(join(directory, 'custom/tables'))) {
      const text = await readOpen(file).catch(() => '');
      if (new RegExp(`^  name:\\s*["']?${escape(name)}["']?\\s*(#.*)?$`, 'm').test(text)) {
        return tableFields(text);
      }
    }
    return [];
  }
}

function escape(text: string): string {
  return text.replaceAll(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** The YAML files below a folder, or none when it is not there. */
async function yamlFiles(folder: string): Promise<string[]> {
  const names = await readdir(folder, { recursive: true }).catch(() => [] as string[]);
  return names.filter((name) => name.endsWith('.yaml')).map((name) => join(folder, name));
}
