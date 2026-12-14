import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import * as vscode from 'vscode';
import { appDirectory } from '../app/application';
import type { BaseWorkspace } from '../base/workspace';
import type { ContainerManager } from '../container/manager';
import {
  attachConfiguration,
  DEBUG_PORT,
  modulePath,
  serverFolder,
  unpackBuildSource,
} from '../debug/attach';
import {
  ERROR_FUNCTIONS,
  errorFrame,
  errorText,
  hasErrorFunctions,
  type Frame,
} from '../debug/errors';
import { messages } from '../messages';
import { isLocal, type Target } from '../publish/config';
import type { Session } from '../publish/session';
import type { ServerClient } from '../server/client';

/** Marks the debug sessions the extension started, with the server they debug. */
const MARK = 'goeasyerpServer';
const CONTEXT = 'goeasyerp.debugging';

export interface Attach {
  workspace: BaseWorkspace;
  target: Target;
  client: ServerClient;
  session: Session;
  signal: AbortSignal;
}

/** Attaches the Go debugger to the server after a publish. */
export class AppDebugger implements vscode.Disposable {
  private readonly sessions = new Set<vscode.DebugSession>();
  private readonly watched: vscode.Disposable[] = [];
  /** What the publish that attached was started with. */
  private configuration: vscode.DebugConfiguration | undefined;
  /** The status bar's text while stopped on an error. */
  private stopped: vscode.Disposable | undefined;

  constructor(
    private readonly storage: string,
    private readonly containers: ContainerManager,
    private readonly memory: vscode.Memento,
    private readonly output: vscode.OutputChannel,
  ) {}

  register(): vscode.Disposable[] {
    const context = () => {
      const active = vscode.debug.activeDebugSession;
      void vscode.commands.executeCommand(
        'setContext',
        CONTEXT,
        active?.configuration[MARK] !== undefined,
      );
    };
    this.watched.push(
      vscode.debug.onDidStartDebugSession((session) => {
        if (session.configuration[MARK] !== undefined) {
          this.sessions.add(session);
        }
      }),
      vscode.debug.onDidTerminateDebugSession((session) => {
        if (this.sessions.delete(session) && this.sessions.size === 0) {
          this.stopped?.dispose();
          this.breakOnErrors(false);
        }
      }),
      vscode.debug.onDidChangeActiveDebugSession(context),
      vscode.debug.registerDebugAdapterTrackerFactory('go', {
        createDebugAdapterTracker: (session) =>
          session.configuration[MARK] === undefined ? undefined : this.track(session),
      }),
    );
    // What a window that closed while debugging left in the list.
    this.breakOnErrors(false);
    return [
      this,
      // F5 means Continue while a session is attached; this is F5 while nothing is stopped.
      vscode.commands.registerCommand('goeasyerp.publishAgain', async () => {
        if (this.configuration) {
          await vscode.debug.startDebugging(undefined, this.configuration);
        }
      }),
    ];
  }

  dispose(): void {
    for (const watcher of this.watched) {
      watcher.dispose();
    }
  }

  /** Detaches from a server: a publish must not find it stopped at a breakpoint. */
  async detach(server: string): Promise<void> {
    for (const session of this.sessions) {
      if (session.configuration[MARK] === server) {
        await vscode.debug.stopDebugging(session);
      }
    }
  }

  /** Attaches to the build the server runs. What keeps it from that is told, not thrown. */
  async attach(configuration: vscode.DebugConfiguration, options: Attach): Promise<void> {
    const { workspace, target, client, session, signal } = options;
    const { build, version, debugger: debugged } = await client.version(signal);
    if (!isLocal(target.server)) {
      this.output.appendLine(messages.debugOtherComputer(target.server));
      return;
    }
    const zip = debugged ? await session.request((c) => c.buildSource(build, signal)) : undefined;
    if (!zip) {
      this.output.appendLine(messages.debuggerOff(target.server));
      await this.tellOnce('debuggerOff', messages.debuggerOff(target.server));
      return;
    }

    const folder = appDirectory(workspace.app);
    const module = modulePath(await readFile(join(folder, 'go.mod'), 'utf8'));
    const base = await workspace.source();
    if (!module || !base || (await workspace.lastVersion()) !== version) {
      this.output.appendLine(messages.debugNoSource(version));
      return;
    }
    const buildSource = await unpackBuildSource(
      join(this.storage, serverFolder(target.server)),
      build,
      zip,
    );
    const port = target.debugPort ?? (await this.containerPort(target.server)) ?? DEBUG_PORT;
    signal.throwIfAborted();
    this.configuration = configuration;
    const known = hasErrorFunctions(version);
    this.breakOnErrors(target.breakOnError && known);
    if (target.breakOnError && !known) {
      this.output.appendLine(messages.noBreakOnError(version));
      void vscode.window.showWarningMessage(messages.noBreakOnError(version));
    }
    const started = await vscode.debug.startDebugging(
      vscode.workspace.getWorkspaceFolder(vscode.Uri.file(workspace.app.root)),
      {
        ...attachConfiguration({
          port,
          app: { folder, module },
          buildSource,
          work: workspace.work,
          base,
        }),
        [MARK]: target.server,
      },
    );
    if (!started) {
      throw new Error(messages.debugFailed(port));
    }
    // Not awaited: the publish is over, whenever the message is read.
    void this.tellOnce('breakpoints', messages.debugStops);
  }

  /**
   * Adds or removes the breakpoints of breakOnError. They are ordinary function breakpoints, so
   * that they show under Breakpoints, where they can be switched off.
   */
  private breakOnErrors(on: boolean): void {
    const ours = vscode.debug.breakpoints.filter(
      (each) =>
        each instanceof vscode.FunctionBreakpoint && ERROR_FUNCTIONS.includes(each.functionName),
    );
    if (on && ours.length === 0) {
      vscode.debug.addBreakpoints(
        ERROR_FUNCTIONS.map((name) => new vscode.FunctionBreakpoint(name)),
      );
    } else if (!on && ours.length > 0) {
      vscode.debug.removeBreakpoints(ours);
    }
  }

  private track(session: vscode.DebugSession): vscode.DebugAdapterTracker {
    return {
      onWillReceiveMessage: (message: { command?: string }) => {
        if (['continue', 'next', 'stepIn', 'stepOut'].includes(message.command ?? '')) {
          this.stopped?.dispose();
        }
      },
      onDidSendMessage: (message: {
        event?: string;
        body?: { reason?: string; threadId?: number };
      }) => {
        const { reason, threadId } = message.body ?? {};
        if (message.event === 'stopped' && reason === 'function breakpoint') {
          void this.showError(session, threadId!).catch((error: unknown) =>
            this.output.appendLine(String(error)),
          );
        }
      },
    };
  }

  /** A stop on an error: says which, and shows the code that made it. */
  private async showError(session: vscode.DebugSession, threadId: number): Promise<void> {
    const stack = async () =>
      (
        (await session.customRequest('stackTrace', { threadId, levels: 30 })) as {
          stackFrames: Frame[];
        }
      ).stackFrames;
    const frames = await stack();
    const frame = errorFrame(frames);
    if (!frame) {
      return; // a function breakpoint of the developer's own
    }
    const evaluate = async (expression: string, frameId: number) =>
      (
        (await session.customRequest('evaluate', {
          expression,
          frameId,
          context: 'repl',
        })) as { result: string }
      ).result;
    let text: string;
    try {
      text = errorText(await evaluate('call err.Error()', frames[0].id));
    } catch {
      // the frames have new numbers after a call, also a failed one
      text = await evaluate('err', (await stack())[0].id).catch(() => '');
    }
    const message = messages.stoppedOnError(text);
    this.stopped?.dispose();
    this.stopped = vscode.window.setStatusBarMessage(message);
    this.output.appendLine(message);
    void this.tellOnce('errorStops', messages.errorStops);

    const path = frame.source?.path;
    if (path) {
      // After VS Code has shown the top frame, which is the base's hook.
      await new Promise((resolve) => setTimeout(resolve, 500));
      const line = new vscode.Range(frame.line - 1, 0, frame.line - 1, 0);
      await vscode.window.showTextDocument(vscode.Uri.file(path), { selection: line });
    }
  }

  private async containerPort(server: string): Promise<number | undefined> {
    const port = Number(new URL(server).port);
    const container = (await this.containers.store.list()).find((each) => each.port === port);
    return container && this.containers.debugPort(container);
  }

  private async tellOnce(key: string, text: string): Promise<void> {
    const name = `told.${key}`;
    if (!this.memory.get(name)) {
      await this.memory.update(name, true);
      void vscode.window.showInformationMessage(text);
    }
  }
}
