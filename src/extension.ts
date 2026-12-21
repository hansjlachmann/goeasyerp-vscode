import { join } from 'node:path';
import * as vscode from 'vscode';
import { Catalogs } from './base/catalogs';
import { BaseCommands } from './commands/base';
import { CompileCommands } from './commands/compile';
import { ContainerCommands } from './commands/containers';
import { AppDebugger } from './commands/debugger';
import { EditingCommands } from './commands/editing';
import { NewAppCommand } from './commands/newApp';
import { ObjectReferences } from './commands/objects';
import { TableRelations } from './commands/relations';
import { PageFields } from './commands/pagefields';
import { PublishCommands } from './commands/publish';
import { SkippedFiles } from './commands/files';
import { YamlSchemas } from './commands/schemas';
import { TranslationCommands } from './commands/translations';
import { ServerStatus } from './commands/server';
import { Docker } from './container/docker';
import { ContainerManager } from './container/manager';
import { ContainerStore } from './container/store';
import { GoToolchains } from './go/toolchain';
import { messages } from './messages';
import { run } from './runner';

export function activate(context: vscode.ExtensionContext): void {
  const output = vscode.window.createOutputChannel(messages.outputChannelName);
  const docker = new Docker(run);
  const store = new ContainerStore(join(context.globalStorageUri.fsPath, 'containers'));
  const manager = new ContainerManager(store, docker);
  const containers = new ContainerCommands(manager, docker, context.secrets, output);
  const goStorage = join(context.globalStorageUri.fsPath, 'go');
  const base = new BaseCommands(
    new GoToolchains(goStorage, run),
    run,
    goStorage,
    context.environmentVariableCollection,
    output,
  );

  const compiler = new CompileCommands(base, run, output);

  const status = new ServerStatus(base);
  const debug = new AppDebugger(
    join(context.globalStorageUri.fsPath, 'debug'),
    manager,
    context.globalState,
    output,
  );
  const catalogs = new Catalogs(async () => (await base.open())?.source());

  context.subscriptions.push(
    output,
    vscode.commands.registerCommand('goeasyerp.showOutput', () => output.show()),
    ...containers.register(),
    new NewAppCommand(manager, context.secrets).register(),
    ...base.register(),
    ...compiler.register(),
    ...new PublishCommands(base, compiler, context.secrets, output, status, debug).register(),
    ...debug.register(),
    ...status.register(),
    ...new EditingCommands(base).register(),
    ...new ObjectReferences(base, catalogs).register(),
    ...new TableRelations(base, catalogs).register(),
    ...new PageFields(base, catalogs).register(),
    ...new YamlSchemas(base).register(),
    ...new SkippedFiles(base).register(),
    ...new TranslationCommands(base, compiler, output).register(),
  );
  // Not awaited: it downloads, and activation must not wait for that.
  void base.activate();
  void status.start();
}
