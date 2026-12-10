import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import * as vscode from 'vscode';
import { pathInApp } from '../app/application';
import { parseSchemaUri, schemaName, schemaUri, SCHEMA_SCHEME } from '../base/schemas';
import type { BaseCommands } from './base';

/** What the YAML extension offers to those who supply schemas. */
interface YamlApi {
  registerContributor(
    scheme: string,
    requestSchema: (resource: string) => string | undefined,
    requestSchemaContent: (uri: string) => Promise<string>,
  ): boolean;
}

/**
 * Gives the YAML extension the schemas of the base for the app's files, so keys, values and
 * mistakes are known as the developer types. The schemas come with the base's source, for the
 * version the app uses: nothing is downloaded, and no setting is written.
 */
export class YamlSchemas {
  constructor(private readonly base: BaseCommands) {}

  register(): vscode.Disposable[] {
    // Not awaited: the YAML extension may start after this one.
    void this.connect();
    return [];
  }

  private async connect(): Promise<void> {
    if (!(await this.base.open())) {
      return;
    }
    const api = await vscode.extensions.getExtension<YamlApi>('redhat.vscode-yaml')?.activate();
    api?.registerContributor?.(
      SCHEMA_SCHEME,
      (resource) => this.schemaFor(resource),
      (uri) => this.content(uri),
    );
  }

  private schemaFor(resource: string): string | undefined {
    const workspace = this.base.current;
    if (!workspace) {
      return undefined;
    }
    const name = schemaName(pathInApp(workspace.app, vscode.Uri.parse(resource).fsPath));
    const schemas = workspace.schemasSync();
    return name && schemas && existsSync(join(schemas.folder, `${name}.schema.json`))
      ? schemaUri(schemas.version, name)
      : undefined;
  }

  private async content(uri: string): Promise<string> {
    const parsed = parseSchemaUri(uri);
    const schemas = parsed && this.base.current?.schemasSync(parsed.version);
    if (!parsed || !schemas) {
      throw new Error(`No schema for ${uri}`);
    }
    return readFile(join(schemas.folder, `${parsed.name}.schema.json`), 'utf8');
  }
}
