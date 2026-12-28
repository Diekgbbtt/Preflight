import * as path from "node:path";
import * as vscode from "vscode";
import { TaskService, type DeepReviewRecord, type Question, type SendRecord, type TaskEventPayload } from "@prompt-preflight/core";
import { CONSENT_VERSION, consentKey, consentMessage, parseConsent, type IncludeCode } from "./privacy";
import { AgentUsageRecovery, terminalSessionId } from "./agentUsageRecovery";
import { DebugController } from "./debug/controller";
import { LearnedTierClient } from "./learned/client";
import { PromptPanel } from "./panel";
import { JsonlRepository } from "./repository";
import { StudyLog } from "./studyLog";
import { WorkspaceIndex } from "./workspace";

let debugController: DebugController | undefined;
let taskServiceRef: TaskService | undefined;

export async function activate(context: vscode.ExtensionContext): Promise<{
  debug: { acceptNotice(): Promise<void> };
  learnedTier: LearnedTierClient;
}> {
  const workspace = new WorkspaceIndex();
  const learnedTier = new LearnedTierClient({
    assetDir: path.join(context.extensionUri.fsPath, "dist", "learned-tier"),
    workerPath: path.join(context.extensionUri.fsPath, "dist", "learned-worker.js"),
  });
  const log = new StudyLog(context.globalStorageUri);
  const usageRecovery = new AgentUsageRecovery({ storagePath: context.globalStorageUri.fsPath, log });
  const recoverUsage = () => { void usageRecovery.recover().catch(() => console.error("Preflight agent usage recovery will retry")); };
  recoverUsage();
  const usageTimer = setInterval(recoverUsage, 30_000);
  usageTimer.unref();
  const debug = new DebugController(context);
  await debug.start();
  debugController = debug;

  const storage = context.globalStorageUri.fsPath;
  const tasks = new JsonlRepository<TaskEventPayload>(path.join(storage, "tasks.jsonl"));
  const questions = new JsonlRepository<Question>(path.join(storage, "questions.jsonl"));
  const reviews = new JsonlRepository<DeepReviewRecord>(path.join(storage, "reviews.jsonl"));
  const sends = new JsonlRepository<SendRecord>(path.join(storage, "sends.jsonl"));
  const consent = () => parseConsent(context.globalState.get<unknown>(consentKey(CONSENT_VERSION)));
  const taskService = new TaskService(tasks, {
    deleteStores: { questions, reviews, sends },
  });
  taskServiceRef = taskService;
  const panel = new PromptPanel(context.extensionUri, workspace, log, sends, debug, usageRecovery, { reviews, questions, consent }, taskService, learnedTier);

  // Fire and forget: activation never waits on the answer.
  void ensureConsent(context);

  context.subscriptions.push(
    { dispose: () => clearInterval(usageTimer) },
    { dispose: () => void learnedTier.dispose() },
    { dispose: () => panel.dispose() },
    vscode.window.onDidCloseTerminal(terminal => {
      const options = terminal.creationOptions;
      const sessionId = terminalSessionId("shellArgs" in options || "env" in options ? options : {});
      if (sessionId) void usageRecovery.closeSession(sessionId).catch(() => console.error("Preflight terminal usage will be recovered later"));
    }),
    { dispose: () => void debug.shutdown() },
    workspace,
    vscode.window.registerWebviewViewProvider(PromptPanel.viewId, panel, {
      webviewOptions: { retainContextWhenHidden: true },
    }),
    vscode.commands.registerCommand("promptPreflight.focus", () =>
      vscode.commands.executeCommand(`${PromptPanel.viewId}.focus`),
    ),
    vscode.commands.registerCommand("promptPreflight.checkSelection", async () => {
      const editor = vscode.window.activeTextEditor;
      const text = editor?.document.getText(editor.selection);
      if (!text) return;
      await vscode.commands.executeCommand(`${PromptPanel.viewId}.focus`);
      panel.setText(text);
    }),
    vscode.commands.registerCommand("promptPreflight.openStudyLog", async () => {
      try {
        await vscode.window.showTextDocument(log.uri);
      } catch {
        void vscode.window.showInformationMessage(
          log.enabled ? "No study log yet. Send a prompt first." : "Study logging is off. Enable promptPreflight.studyLog.enabled.",
        );
      }
    }),
    vscode.commands.registerCommand("promptPreflight.openDebugLog", () => debug.showLog()),
    vscode.commands.registerCommand("promptPreflight.openDebugLogFile", () => debug.openLogFile()),
    vscode.commands.registerCommand("promptPreflight.clearDebugLog", () => debug.clear()),
    vscode.commands.registerCommand("promptPreflight.clearHistory", async () => {
      const answer = await vscode.window.showWarningMessage(
        "Delete all tasks with their questions, reviews and send records? Settings, the study log, and the debug log are kept.",
        { modal: true },
        "Delete",
      );
      if (answer !== "Delete") return;
      try {
        const results = await Promise.all([tasks.clear(), questions.clear(), reviews.clear(), sends.clear()]);
        const deleted = results.reduce((sum, r) => sum + r.deleted, 0);
        // The panel must not keep writing into the cleared tasks (#92).
        await panel.forgetStoredTasks();
        void vscode.window.showInformationMessage(`Deleted ${deleted} stored event${deleted === 1 ? "" : "s"}.`);
      } catch {
        void vscode.window.showErrorMessage("Prompt Preflight could not clear the stored history.");
      }
    }),
  );
  return { debug: { acceptNotice: () => debug.acceptNotice() }, learnedTier };
}

export async function deactivate(): Promise<void> {
  await taskServiceRef?.flush().catch(() => console.error("Preflight could not store the last task draft"));
  taskServiceRef = undefined;
  await debugController?.shutdown();
  debugController = undefined;
}

/**
 * First-use consent. Shown only while no valid current-version record exists.
 * A dismissed notice is not a decision and is not persisted.
 */
async function ensureConsent(context: vscode.ExtensionContext): Promise<void> {
  const stored = context.globalState.get<unknown>(consentKey(CONSENT_VERSION));
  if (parseConsent(stored)) return;

  const answer = await vscode.window.showInformationMessage(consentMessage(), { modal: true }, "Accept", "Decline");
  if (answer === undefined) return;

  const record = {
    version: CONSENT_VERSION,
    decision: answer === "Accept" ? ("accepted" as const) : ("declined" as const),
    decidedAt: new Date().toISOString(),
  };
  await context.globalState.update(consentKey(CONSENT_VERSION), record);

  if (record.decision === "declined") await disableIncludeCode();
}

/**
 * On decline, turn includeCode off everywhere. The global off is written first
 * as the baseline for folders without an override, then every workspace folder
 * that defines the value and the workspace scope are updated too. Folder URIs
 * are deduplicated by their string form. Any failed update is recorded and the
 * warning tells the user to switch the setting off by hand.
 */
async function disableIncludeCode(): Promise<void> {
  const activeUri = vscode.window.activeTextEditor?.document.uri;
  const uris: vscode.Uri[] = [];
  for (const folder of vscode.workspace.workspaceFolders ?? []) {
    if (!uris.some((u) => u.toString() === folder.uri.toString())) uris.push(folder.uri);
  }
  if (activeUri && !uris.some((u) => u.toString() === activeUri.toString())) uris.push(activeUri);

  const configFor = (uri?: vscode.Uri) => vscode.workspace.getConfiguration("promptPreflight", uri);
  const OFF = "off" as IncludeCode;

  let failed = false;
  try {
    await vscode.workspace
      .getConfiguration("promptPreflight")
      .update("context.includeCode", OFF, vscode.ConfigurationTarget.Global);
  } catch {
    failed = true;
  }

  for (const uri of uris) {
    const inspected = configFor(uri).inspect<IncludeCode>("context.includeCode");
    if (inspected?.workspaceFolderValue === undefined) continue;
    try {
      await configFor(uri).update("context.includeCode", OFF, vscode.ConfigurationTarget.WorkspaceFolder);
    } catch {
      failed = true;
    }
  }

  const workspaceInspected = configFor(activeUri).inspect<IncludeCode>("context.includeCode");
  if (workspaceInspected?.workspaceValue !== undefined) {
    try {
      await configFor(activeUri).update("context.includeCode", OFF, vscode.ConfigurationTarget.Workspace);
    } catch {
      failed = true;
    }
  }

  if (failed) {
    void vscode.window.showWarningMessage(
      "Prompt Preflight could not disable code inclusion. Set promptPreflight.context.includeCode to off in Settings.",
    );
  }
}
