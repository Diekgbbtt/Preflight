import { randomUUID } from "node:crypto";
import * as vscode from "vscode";
import {
  ACTION_LABELS,
  analyzeRules,
  deepReviewView,
  FeedbackService,
  hashManifest,
  loadDeepSession,
  amendAnswerEvent,
  answerEvent,
  deleteAnswerEvent,
  parseAmendMessage,
  parseAnswersMessage,
  qaFrom,
  recordedQuestions,
  QUICK_PROMPT_VERSION,
  improvePrompt,
  type DeepReview,
  type DeepReviewRecord,
  type DeepView,
  type FeedbackAction,
  type MissingLeafSentenceInput,
  type ModelUsage,
  type Question,
  hashPrompt,
  isFreshScore,
  GatePolicy,
  SessionService,
  presentFeedback,
  type LayeredScoreReport,
  type QuickResult,
  type SendRecord,
  type RuleReport,
  CODEX_TIMEOUT_MS,
  CLAUDE_TIMEOUT_MS,
  createProvider,
  cliMissingError,
  cliPathKey,
  cliPresent,
  feedbackLogMessage,
  feedbackMessage,
  isRetryable,
  providerErrorMessage,
  mapError,
  resolveProfile,
  type FeedbackError,
  type ProviderId,
  type ReviewMode,
} from "@prompt-preflight/core";
import type { JsonlRepository } from "./repository";
import { deepGrounding, deepSources } from "./deepContext";
import { createInstructionLoader, readInstructionConfig } from "./instructionFiles";
import { consentedIncludeCode, redact, type ConsentRecord, type IncludeCode } from "./privacy";
import type { AgentUsageRecovery } from "./agentUsageRecovery";
import type { DebugTrace, ReviewTrace } from "./debug/types";
import type { StudyLinks } from "./studyEvents";
import { readModelConfig } from "./modelSettings";
import { prepareClaudeSession, sendPrompt } from "./send";
import type { StudyLog } from "./studyLog";
import type { WorkspaceIndex } from "./workspace";
import { parseWebviewMessage, type HostMessage } from "./protocol";
import { INITIAL_STATE, transition, type PanelEvent, type PanelState } from "./panelState";
import { TASK_TITLE_CHARS, type TaskState, TaskService } from "@prompt-preflight/core";
import type { LearnedTierClient } from "./learned/client";

type DeepViewMessage = Extract<HostMessage, { type: "deepView" }>;

/** Where deep reviews and their questions are stored, and the user's code-sharing consent. */
export interface DeepStore {
  reviews: JsonlRepository<DeepReviewRecord>;
  questions: JsonlRepository<Question>;
  consent(): ConsentRecord | null;
}

/** Per-draft numbers for the study log; reset after each send. */
interface Draft {
  id: string;
  sendId: string;
  startedAt?: number;
  firstScore?: number;
  quickReviews: number;
  deepReviews: number;
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
  usedImproved: boolean;
}

/** Default pause before highlights and notes update (#86); promptPreflight.feedbackPauseMs overrides it. */
export const FEEDBACK_PAUSE_MS = 800;
const newDraft = (): Draft => ({ id: randomUUID(), sendId: randomUUID(), quickReviews: 0, deepReviews: 0, inputTokens: 0, outputTokens: 0, costUsd: 0, usedImproved: false });

export class PromptPanel implements vscode.WebviewViewProvider {
  static readonly viewId = "promptPreflight.panel";

  private view?: vscode.WebviewView;
  private text = "";
  private analysis?: RuleReport;
  private score: LayeredScoreReport | null = null;
  private quick?: QuickResult;
  private quickText = "";
  private sending = false;
  private enhancing = false;
  private revision = 0;
  private quickPending?: { text: string; promise: Promise<LayeredScoreReport | null> };
  private readonly feedback = new FeedbackService({ now: Date.now });
  private improved?: string;
  private deep?: { text: string; review: DeepReview };
  private deepView?: DeepViewMessage;
  /** One Submit at a time, so two quick clicks never store the answers twice. */
  private submitting = false;
  private draft = newDraft();
  private pauseTimer?: NodeJS.Timeout;
  private running: Partial<Record<ReviewMode, AbortController>> = {};
  private state: PanelState = INITIAL_STATE;
  /** The task the panel works in; undefined for the ephemeral placeholder (#92). */
  private taskId?: string;
  private task?: TaskState;
  private ensuring?: Promise<TaskState>;

  constructor(
    private readonly extensionUri: vscode.Uri,
    private readonly workspace: WorkspaceIndex,
    private readonly log: StudyLog,
    private readonly sends: JsonlRepository<SendRecord>,
    private readonly debug: DebugTrace,
    private readonly usageRecovery: AgentUsageRecovery,
    private readonly store: DeepStore,
    private readonly tasks: TaskService,
    private readonly learnedTier?: LearnedTierClient,
  ) {}

  resolveWebviewView(view: vscode.WebviewView): void {
    this.view = view;
    view.webview.options = { enableScripts: true, localResourceRoots: [vscode.Uri.joinPath(this.extensionUri, "media")] };
    view.webview.html = this.html(view.webview);
    view.webview.onDidReceiveMessage((m: unknown) => this.onMessage(m));
    view.onDidChangeVisibility(() => view.visible && void this.workspace.refresh());
    const settings = vscode.workspace.onDidChangeConfiguration?.(event => {
      if (event.affectsConfiguration("promptPreflight.sendTo")) this.postSendTarget();
    });
    view.onDidDispose?.(() => settings?.dispose());
  }

  /** Put text into the prompt box, e.g. from an editor selection. */
  setText(text: string): void {
    // The textarea exposes LF even when editor selections use CRLF.
    text = text.replace(/\r\n?/g, "\n");
    this.post({ type: "setText", text });
    this.onInput(text, true);
  }

  private post(msg: HostMessage): void {
    void this.view?.webview.postMessage(msg);
  }

  private dispatch(event: PanelEvent): void {
    const previous = this.state;
    this.state = transition(previous, event);
    if (this.state === previous) return;
    this.debug.event("ui.state", {
      "prompt_preflight.event": event.type,
      "prompt_preflight.score_state": this.state.score,
      "prompt_preflight.quick_state": this.state.quick,
      "prompt_preflight.deep_state": this.state.deep,
      "prompt_preflight.rewrite_state": this.state.rewrite,
    }, "debug");
  }

  /** The score message always follows the state machine. */
  private postScore(text = this.text): void {
    this.post({ type: "score", text, state: this.state.score, score: this.state.score === "scored" ? this.score : null });
  }

  private cfg() {
    return vscode.workspace.getConfiguration("promptPreflight");
  }

  private sendTarget(): SendRecord["target"] {
    return this.cfg().get<string>("sendTo", "terminal") === "clipboard" ? "clipboard" : "terminal";
  }

  private postSendTarget(): void {
    this.post({ type: "sendTarget", target: this.sendTarget() });
  }

  private async onMessage(value: unknown): Promise<void> {
    const parsed = parseWebviewMessage(value);
    if (!parsed.ok) {
      this.debug.event("ui.invalid_message", { "prompt_preflight.reason": parsed.reason }, "warn");
      return;
    }
    const m = parsed.message;
    if (m.type !== "input" && m.type !== "ready") {
      this.debug.event("ui.action", { "prompt_preflight.action": m.type }, "info");
    }
    switch (m.type) {
      case "ready":
        this.postSendTarget();
        if (this.text) this.post({ type: "setText", text: this.text });
        this.onInput(this.text, true);
        if (this.task) this.post({ type: "taskTitle", title: this.task.title });
        if (this.deepView) this.post(this.deepView);
        await this.postCatalog();
        break;
      case "feedbackAction":
        runFeedbackAction(m.action, () => void this.enhance(), readModelConfig().provider);
        break;
      case "answers":
        // Shape checked by the protocol; content by parseAnswersMessage inside submitAnswers.
        await this.submitAnswers(m);
        break;
      case "amendOptions":
        await this.showAmendCard(m);
        break;
      case "amendAnswer":
        // Shape checked by the protocol; content by parseAmendMessage inside submitAmend.
        await this.submitAmend(m);
        break;
      case "deleteAnswer":
        await this.submitDelete(m);
        break;
      case "input":
        this.onInput(m.text);
        break;
      case "enhance":
        await this.enhance();
        break;
      case "deepReview":
        await this.runReview("deep");
        break;
      case "improve":
        await this.runImprove();
        break;
      case "useImproved":
        if (this.improved) {
          this.draft.usedImproved = true;
          this.setText(this.improved);
        }
        break;
      case "copy":
        if (this.text.trim()) {
          try {
            await vscode.env.clipboard.writeText(this.text);
            this.post({ type: "copied" });
          } catch { void vscode.window.showErrorMessage("Could not copy the prompt. Try again."); }
        }
        break;
      case "send":
        await this.send();
        break;
      case "newTask":
        await this.newTask();
        break;
      case "openTask":
        await this.openTask(m.taskId);
        break;
      case "deleteTask":
        await this.deleteTask(m.taskId);
        break;
      case "renameTask":
        await this.renameTask(m.taskId, m.title);
        break;
    }
  }

  // Local rules run on every input. Models run only for an explicit enhancement.
  /** settle: show the local notes now (new text from the host); typing waits for a pause (#86). */
  private onInput(text: string, settle = false): void {
    const changed = this.text !== text;
    if (changed) this.revision++;
    this.text = text;
    this.saveDraftSoon();
    // A running deep review or rewrite finishes, and an improved prompt stays: they belong to the draft, not its text (#99).
    if (text.trim() && this.draft.startedAt === undefined) this.draft.startedAt = Date.now();
    // Reaching 15 characters initializes the ephemeral placeholder (#92).
    if (!this.task && text.length >= TASK_TITLE_CHARS && text.trim()) {
      void this.ensureTask(text).catch(() => console.error("Preflight could not store the task"));
    }
    this.analysis = analyzeRules(text, this.workspace.context());
    this.debug.event("ui.input", {
      "prompt_preflight.prompt_chars": text.length,
      "prompt_preflight.words": text.trim().split(/\s+/).filter(Boolean).length,
      "prompt_preflight.findings": this.analysis.findings.length,
      "prompt_preflight.questions": this.analysis.questions.length,
      "prompt_preflight.prompt_hash": hashPrompt(text),
    }, "debug");
    this.dispatch({ type: "input", changed, fresh: isFreshScore(this.score, text), hasScore: !!this.score });
    this.postScore(text);
    clearTimeout(this.pauseTimer);
    const abortedQuick = this.running.quick;
    if (abortedQuick && !abortedQuick.signal.aborted) {
      abortedQuick.abort();
      this.post({ type: "reviewCancelled", mode: "quick" });
    }
    if (abortedQuick && this.running.quick === abortedQuick) delete this.running.quick;
    // Highlights and notes settle together after a pause, so typing does not flicker (#86); typing never schedules inference.
    if (settle) this.postFeedback();
    else this.pauseTimer = setTimeout(() => this.postFeedback(), Math.max(100, this.cfg().get<number>("feedbackPauseMs", FEEDBACK_PAUSE_MS)));
  }

  /** Persists the current draft into its task once the typing is quiet (#92). */
  private saveDraftSoon(): void {
    if (!this.taskId || !this.task) return;
    this.tasks.saveDraft(this.taskId, this.draft.id, this.text);
  }

  /** The workspace folder the panel works in, as the task store keys it. */
  private folderUri(): string {
    return this.workspace.root ? vscode.Uri.file(this.workspace.root).toString() : "";
  }

  /** Posts the workspace's task catalog; the panel's drop-down renders it (#92). */
  private async postCatalog(): Promise<void> {
    const tasks = await this.tasks.catalog(this.folderUri()).catch(error => {
      console.error("Preflight could not read the task catalog", error);
      return [];
    });
    this.post({ type: "taskCatalog", tasks, current: this.taskId ?? null });
  }

  /** Leaves the current work behind and lands on a fresh placeholder (#92). */
  private async newTask(): Promise<void> {
    await this.tasks.flush().catch(error => console.error("Preflight could not store the last task draft", error));
    this.leaveRunningWork();
    this.post({ type: "taskSwitched" });
    this.resetToPlaceholder();
    await this.postCatalog();
  }

  /** Cancels the running reviews of the work the panel is leaving. */
  private leaveRunningWork(): void {
    this.running.quick?.abort(); this.running.deep?.abort();
    delete this.running.quick;
    delete this.running.deep;
  }

  /** Deletes one task atomically; deleting the working task lands on a placeholder (#92). */
  private async deleteTask(taskId: string): Promise<void> {
    const wasCurrent = this.taskId === taskId;
    if (wasCurrent) this.leaveRunningWork();
    try {
      await this.tasks.flush().catch(error => console.error("Preflight could not store the last task draft", error));
      await this.tasks.delete(taskId);
    } catch {
      void vscode.window.showErrorMessage("Preflight could not delete the task. Try again.");
      return;
    }
    if (wasCurrent) {
      this.post({ type: "taskSwitched" });
      this.resetToPlaceholder();
    }
    await this.postCatalog();
  }

  /** Drops every trace of the current task from the panel and lands empty. */
  private resetToPlaceholder(): void {
    this.draft = newDraft();
    this.taskId = undefined;
    this.task = undefined;
    this.ensuring = undefined;
    this.dropTaskViews();
    this.post({ type: "taskTitle", title: null });
    this.setText("");
  }

  /** Clears every view and value the previous task's work produced. */
  private dropTaskViews(): void {
    this.score = null; this.quick = undefined; this.quickText = ""; this.improved = undefined;
    this.deep = undefined; this.deepView = undefined;
  }

  /** After the stored tasks were cleared, the panel starts over instead of writing into dead tasks (#92). */
  async forgetStoredTasks(): Promise<void> {
    this.leaveRunningWork();
    this.post({ type: "taskSwitched" });
    this.resetToPlaceholder();
    await this.postCatalog();
  }

  /** Renames a task's displayed key in place; the task id never changes (#92). */
  private async renameTask(taskId: string, title: string): Promise<void> {
    const state = await this.tasks.rename(taskId, title).catch(error => {
      console.error("Preflight could not rename the task", error);
      return null;
    });
    if (!state) return;
    if (this.taskId === taskId) this.post({ type: "taskTitle", title: state.title });
    await this.postCatalog();
  }

  /** Resumes a past task: its draft, Q&A, reviews and rewrite return (#92). */
  private async openTask(taskId: string): Promise<void> {
    const state = await this.tasks.load(taskId).catch(() => null);
    if (!state) return;
    if (this.taskId === taskId) return this.postCatalog();
    await this.tasks.flush().catch(() => {});
    this.running.quick?.abort(); this.running.deep?.abort();
    delete this.running.quick;
    delete this.running.deep;
    this.post({ type: "taskSwitched" });
    this.draft = newDraft();
    this.draft.id = state.draftId;
    this.taskId = state.taskId;
    this.task = state;
    this.ensuring = undefined;
    this.dropTaskViews();
    this.post({ type: "taskTitle", title: state.title });
    this.setText(state.text);
    await this.restoreDeepView(state.text);
    if (state.improved) {
      this.improved = state.improved;
      this.post({ type: "improved", text: state.text, improved: state.improved });
    }
    await this.postCatalog();
  }

  /** After a resume: the stored deep review and its Q&A for the adopted draft (#92). */
  private async restoreDeepView(text: string): Promise<void> {
    try {
      const session = await loadDeepSession(this.draft.id, this.store);
      if (!session.latest || text !== this.text || this.deepView) return;
      // A review of an older text stays usable (#99); the view marks it stale.
      this.deep = { text, review: session.latest };
      this.showDeepView({ type: "deepView", text, draftId: this.draft.id,
        view: deepReviewView({ review: session.latest, questions: session.questions, draft: text }) });
    } catch { console.error("Preflight could not restore the stored deep review"); }
  }

  /**
   * The task the panel works in. Initialization triggers (typing past 15
   * characters, a send, a deep review) call this; it is idempotent per draft.
   * A task switch while the initialization is in flight supersedes it: the
   * late result is not adopted (#92).
   */
  private ensureTask(text: string): Promise<TaskState> {
    if (this.task) return Promise.resolve(this.task);
    this.ensuring ??= this.tasks.initialize(this.folderUri(), this.draft.id, text).then(task => {
      if (this.ensuring !== pending) return task;
      this.taskId = task.taskId;
      this.task = task;
      this.debug.event("storage.tasks", { "prompt_preflight.task_event": "started" }, "debug");
      this.post({ type: "taskTitle", title: task.title });
      void this.postCatalog();
      return task;
    }).catch(error => {
      if (this.ensuring === pending) this.ensuring = undefined;
      throw error;
    });
    const pending = this.ensuring;
    return this.ensuring;
  }

  private postFeedback(): void {
    clearTimeout(this.pauseTimer);
    if (!this.analysis) return;
    const current = this.quickText === this.text ? this.quick : undefined;
    this.post({ type: "analysis", text: this.text, analysis: this.analysis, feedback: presentFeedback(this.analysis, current) });
  }

  private links(draft = this.draft): StudyLinks { return { draftId: draft.id, sendId: draft.sendId, sessionId: null }; }

  private async record(event: "send" | "score" | "review" | "agent-usage", links: StudyLinks, data: Record<string, unknown>): Promise<void> {
    this.debug.storage("studyLog", { "prompt_preflight.study_log_enabled": this.log.enabled, "prompt_preflight.study_log_event": event });
    try { await this.log.write(event, links, data); }
    catch { console.error("Preflight study log write failed"); }
  }

  // Deep review only reviews; the rewrite runs only on Improve (#89).
  private async enhance(): Promise<void> {
    if (this.enhancing || this.running.deep || this.sending || !this.text.trim()) return;
    this.enhancing = true;
    this.improved = undefined;
    try {
      await this.runReview("deep");
    } finally { this.enhancing = false; }
  }

  /** Saves the answers through C4 (all or nothing). No model call: only Improve rewrites (#89). */
  private async submitAnswers(raw: unknown): Promise<void> {
    const deep = this.deep;
    const draft = this.draft;
    const reject = (reason: string) => this.post({ type: "answersRejected", draftId: draft.id, reason });
    if (this.submitting || this.running.deep || this.sending) return reject("busy");
    // Only a replaced draft (a send, another task) makes answers stale; a text edit never does (#99).
    if (!deep) return reject("stale");
    this.submitting = true;
    try {
      const session = await loadDeepSession(draft.id, this.store);
      // The draft can change while the session loads; never save answers for an edited draft.
      if (draft !== this.draft || deep !== this.deep) return reject("stale");
      const asked = session.questions.filter(q => q.reviewId === session.latest?.id);
      const parsed = parseAnswersMessage(raw, { draftId: draft.id, open: asked });
      if (!parsed.ok) return reject(parsed.reason);
      const now = new Date().toISOString();
      const byId = new Map(asked.map(q => [q.id, q]));
      for (const answer of parsed.answers) await this.store.questions.append(answerEvent(byId.get(answer.id)!, answer, now));
      if (draft !== this.draft || deep !== this.deep) return reject("stale");
      // An improved prompt from before these answers is outdated; Improve writes a new one (#89).
      this.improved = undefined;
      // Always answer the webview: the saved answers move to the history even if the text changed meanwhile.
      await this.refreshDeepView(deep.text, draft);
    } catch {
      reject("error");
    } finally { this.submitting = false; }
  }

  /** Posts the C5 view again from the stored review and questions, e.g. after answers were saved. */
  private async refreshDeepView(text: string, draft: Draft): Promise<void> {
    const session = await loadDeepSession(draft.id, this.store);
    this.showDeepView({ type: "deepView", text, draftId: draft.id, usage: this.deepView?.usage,
      view: deepReviewView({ review: session.latest, questions: session.questions, draft: this.text }) });
  }

  /**
   * The amend card for one recorded question (#98). Its options are lazy-loaded
   * from the store when the question is opened, so the history carries only ids.
   */
  private async showAmendCard(m: { draftId: string; questionId: string }): Promise<void> {
    const deep = this.deep;
    const draft = this.draft;
    const reject = (reason: string) => this.post({ type: "amendRejected", draftId: draft.id, questionId: m.questionId, reason });
    if (this.submitting || this.running.deep || this.sending) return reject("busy");
    if (!deep) return reject("stale");
    if (m.draftId !== draft.id) return reject("wrong-draft");
    try {
      const session = await loadDeepSession(draft.id, this.store);
      if (draft !== this.draft || deep !== this.deep) return reject("stale");
      const question = recordedQuestions(session.questions).find(q => q.id === m.questionId);
      if (!question) return reject("unknown-or-open-id");
      this.post({
        type: "amendCard", draftId: draft.id, questionId: question.id,
        question: question.question, why: question.why, options: question.options,
        ...(question.optionsFrom ? { optionsFrom: question.optionsFrom } : {}),
        ...(question.answer?.text.trim() ? { answer: { text: question.answer.text, ...(question.answer.option !== undefined ? { option: question.answer.option } : {}) } } : {}),
        skipped: !!question.skippedAt,
      });
    } catch {
      reject("error");
    }
  }

  /** Saves an amended answer (all or nothing). No model call: only Improve rewrites (#89, #98). */
  private async submitAmend(m: { draftId: string; questionId: string; text?: unknown; option?: unknown; skip?: unknown }): Promise<void> {
    const deep = this.deep;
    const draft = this.draft;
    const reject = (reason: string) => this.post({ type: "amendRejected", draftId: draft.id, questionId: m.questionId, reason });
    if (this.submitting || this.running.deep || this.sending) return reject("busy");
    if (!deep) return reject("stale");
    if (m.draftId !== draft.id) return reject("wrong-draft");
    this.submitting = true;
    try {
      const session = await loadDeepSession(draft.id, this.store);
      // The draft can change while the session loads; never amend for an edited draft.
      if (draft !== this.draft || deep !== this.deep) return reject("stale");
      const parsed = parseAmendMessage(m, { draftId: draft.id, recorded: recordedQuestions(session.questions) });
      if (!parsed.ok) return reject(parsed.reason);
      const question = recordedQuestions(session.questions).find(q => q.id === parsed.questionId)!;
      await this.store.questions.append(amendAnswerEvent(question, parsed.input, new Date().toISOString()));
      if (draft !== this.draft || deep !== this.deep) return reject("stale");
      // An improved prompt from before the amendment is outdated; Improve writes a new one (#89).
      this.improved = undefined;
      await this.refreshDeepView(deep.text, draft);
    } catch {
      reject("error");
    } finally { this.submitting = false; }
  }

  /** Removes one recorded answer; the question is open again. No model call: only Improve rewrites (#89, #98). */
  private async submitDelete(m: { draftId: string; questionId: string }): Promise<void> {
    const deep = this.deep;
    const draft = this.draft;
    const reject = (reason: string) => this.post({ type: "amendRejected", draftId: draft.id, questionId: m.questionId, reason });
    if (this.submitting || this.running.deep || this.sending) return reject("busy");
    if (!deep) return reject("stale");
    if (m.draftId !== draft.id) return reject("wrong-draft");
    this.submitting = true;
    try {
      const session = await loadDeepSession(draft.id, this.store);
      if (draft !== this.draft || deep !== this.deep) return reject("stale");
      const question = recordedQuestions(session.questions).find(q => q.id === m.questionId);
      if (!question) return reject("unknown-or-open-id");
      await this.store.questions.append(deleteAnswerEvent(question, new Date().toISOString()));
      if (draft !== this.draft || deep !== this.deep) return reject("stale");
      // An improved prompt from before the delete is outdated; Improve writes a new one (#89).
      this.improved = undefined;
      await this.refreshDeepView(deep.text, draft);
    } catch {
      reject("error");
    } finally { this.submitting = false; }
  }

  private runReview(mode: ReviewMode, attempt = 0, signal?: AbortSignal): Promise<LayeredScoreReport | null> {
    if (mode === "deep") return this.performDeepReview(attempt, signal);
    if (this.quickPending?.text === this.text && !this.running.quick?.signal.aborted) {
      const active = this.running.quick;
      const abort = () => active?.abort();
      const promise = this.quickPending.promise;
      signal?.addEventListener("abort", abort, { once: true });
      return promise.finally(() => signal?.removeEventListener("abort", abort));
    }
    const text = this.text;
    const promise = this.performReview(mode, attempt, signal);
    this.quickPending = { text, promise };
    void promise.finally(() => { if (this.quickPending?.promise === promise) this.quickPending = undefined; });
    return promise;
  }

  // Execution reports provider failures on the explicit review path.
  private async performReview(mode: ReviewMode, attempt = 0, signal?: AbortSignal): Promise<LayeredScoreReport | null> {
    const text = this.text;
    const draft = this.draft;
    if (!text.trim() || signal?.aborted) return null;
    this.running[mode]?.abort();
    const ctrl = new AbortController();
    const abort = () => ctrl.abort();
    signal?.addEventListener("abort", abort, { once: true });
    this.running[mode] = ctrl;
    const started = Date.now();
    this.dispatch({ type: "reviewStarted", mode });
    this.post({ type: "reviewing", mode, text });
    if (mode === "quick") this.postScore(text);
    let trace: ReviewTrace | undefined;
    let providerId: ProviderId | undefined;
    try {
      const config = readModelConfig();
      const profile = resolveProfile(config, mode);
      providerId = profile.provider;
      trace = this.debug.startReview({ mode, attempt, prompt: text, profile });
      const provider = createProvider(profile, config, { cwd: this.workspace.root,
        trace: trace.llm({ mode, generationMethod: "cli", timeoutMs: profile.provider === "codex" ? CODEX_TIMEOUT_MS : CLAUDE_TIMEOUT_MS }) });
      const validation = provider.validateProfile(profile);
      if (!validation.ok) throw new Error(validation.message);
      const run = provider.complete;
      const context = { analysis: this.analysis, projectNotes: this.workspace.notes() };
      const quick = await this.feedback.quick(text, run, profile, context, ctrl.signal);
      if (ctrl.signal.aborted || text !== this.text || draft !== this.draft) return null;
      const usage = quick.usage;
      const latencyMs = Date.now() - started;
      draft[mode === "quick" ? "quickReviews" : "deepReviews"]++;
      draft.inputTokens += usage.inputTokens;
      draft.outputTokens += usage.outputTokens;
      draft.costUsd += usage.costUsd;
      const reviewId = randomUUID();
      const links = { ...this.links(draft), reviewId };
      const metadata = { ...profile, latencyMs, contextManifestHash: null, tokens: usage, cost: usage.costUsd, promptHash: hashPrompt(text) };
      if (mode === "quick") {
        trace.parsed(quick);
        this.quick = quick!;
        this.quickText = text;
        this.score = this.quick.score;
        if (draft.firstScore === undefined && this.score) draft.firstScore = this.score.score;
        this.dispatch({ type: "reviewDone", mode, scored: !!this.score });
        this.postScore(text);
        this.postFeedback();
        const feedback = presentFeedback(this.analysis!, this.quick);
        this.post({ type: "review", mode, text, review: { issues: feedback.issues, questions: [], usage } });
        await this.record("score", links, { ...metadata, scoreSource: "quick", promptVersion: QUICK_PROMPT_VERSION, scoreAvailable: !!quick!.score, score: quick!.score });
      }
      await this.record("review", links, { ...metadata, mode, issueCount: quick?.issues.length });
      return quick?.score ?? null;
    } catch (e) {
      const error = mapError(e);
      trace?.error(e, { code: error.code, action: error.action, retryable: error.retryable });
      trace?.end("error");
      if (ctrl.signal.aborted || text !== this.text || draft !== this.draft) return null;
      if (isRetryable(error) && attempt === 0 && !signal) return this.performReview(mode, 1);
      this.reportError(mode, text, error, providerId);
      return null;
    } finally {
      trace?.end(ctrl.signal.aborted || text !== this.text || draft !== this.draft ? "error" : "ok");
      signal?.removeEventListener("abort", abort);
      if (this.running[mode] === ctrl) {
        delete this.running[mode];
        if (ctrl.signal.aborted) {
          this.dispatch({ type: "reviewCancelled", mode });
          this.post({ type: "reviewCancelled", mode });
          if (mode === "quick" && text === this.text) this.postScore(text);
        }
      }
    }
  }

  /**
   * Deep review through C1 (#46): context sources (C6), instruction files (C3) and
   * stored questions, shown through the C5 view. Code is shared only after consent.
   */
  private async performDeepReview(attempt = 0, signal?: AbortSignal): Promise<null> {
    const text = this.text;
    const draft = this.draft;
    // A running Submit first saves its answers, so the next review sees them.
    if (!text.trim() || signal?.aborted || this.submitting) return null;
    this.running.deep?.abort();
    const ctrl = new AbortController();
    const abort = () => ctrl.abort();
    signal?.addEventListener("abort", abort, { once: true });
    this.running.deep = ctrl;
    this.deep = undefined;
    this.deepView = undefined;
    this.dispatch({ type: "reviewStarted", mode: "deep" });
    this.post({ type: "reviewing", mode: "deep", text });
    let trace: ReviewTrace | undefined;
    let providerId: ProviderId | undefined;
    try {
      // A deep review is also an initialization trigger (#92): the review of a
      // shorter draft joins a task here, before the review is stored.
      await this.ensureTask(text).catch(() => console.error("Preflight could not store the task"));
      const config = readModelConfig();
      const profile = resolveProfile(config, "deep");
      providerId = profile.provider;
      trace = this.debug.startReview({ mode: "deep", attempt, prompt: text, profile });
      const llm = trace.llm({ mode: "deep", generationMethod: "cli", timeoutMs: profile.provider === "codex" ? CODEX_TIMEOUT_MS : CLAUDE_TIMEOUT_MS });
      const provider = createProvider(profile, config, { cwd: this.workspace.root, trace: llm });
      const validation = provider.validateProfile(profile);
      if (!validation.ok) throw new Error(validation.message);
      const includeCode = consentedIncludeCode(this.cfg().get<IncludeCode>("context.includeCode", "prompt-files"), this.store.consent());
      const folders = vscode.workspace.workspaceFolders ?? [];
      const sends = (await this.sends.list()).events;
      let missingLeafSentences: MissingLeafSentenceInput[] | undefined;
      if (this.learnedTier) {
        try {
          const map = await this.learnedTier.analyzeDraft(text);
          const entries = map.missing
            .map((item) => ({ detail: item.detail, leaf: item.leaf, sentences: item.targetSentences ?? [] }))
            .filter((item) => item.sentences.length > 0);
          if (entries.length > 0) missingLeafSentences = entries;
        } catch (error) {
          console.error("Preflight could not prepare learned-tier leaf sentences", error);
        }
      }
      const result = await this.feedback.deep({ draftId: draft.id, draft: text, folders: folders.map(f => f.uri.toString()),
        ...(this.score && isFreshScore(this.score, text) ? { quickScore: { score: this.score.score, context: this.score.dimensions.context, changeReq: this.score.dimensions.changeReq, successCriterions: this.score.dimensions.successCriterions } } : {}),
        ...(missingLeafSentences ? { missingLeafSentences } : {}) }, {
        provider,
        model: profile.model,
        ids: randomUUID,
        reviews: this.store.reviews,
        questions: this.store.questions,
        sources: (d) => deepSources(d, { folders, includeCode, notes: this.workspace.notes(), sends, clock: { now: Date.now }, capabilities: provider.capabilities }),
        redact,
        instructions: createInstructionLoader(),
        instructionConfig: readInstructionConfig(includeCode !== "off"),
        grounding: deepGrounding(text, { folders, includeCode, paths: this.workspace.paths() }),
      }, ctrl.signal);
      if (!result.ok) throw result.error;
      if (ctrl.signal.aborted || draft !== this.draft) return null;
      const review = result.review;
      trace.parsed(review);
      this.dispatch({ type: "reviewDone", mode: "deep" });
      this.deep = { text, review };
      draft.deepReviews++;
      draft.inputTokens += review.usage.inputTokens;
      draft.outputTokens += review.usage.outputTokens;
      draft.costUsd += review.usage.costUsd;
      const session = await loadDeepSession(draft.id, this.store);
      this.showDeepView({ type: "deepView", text, draftId: draft.id, usage: review.usage, view: deepReviewView({ review: session.latest, questions: session.questions, draft: text }) });
      await this.record("review", { ...this.links(draft), reviewId: result.reviewId }, {
        ...profile, mode: "deep", latencyMs: review.latency, contextManifestHash: hashManifest(review.contextManifest), tokens: review.usage, cost: review.usage.costUsd,
        promptHash: hashPrompt(text), promptVersion: review.promptVersion,
      });
      return null;
    } catch (e) {
      const error = mapError(e);
      trace?.error(e, { code: error.code, action: error.action, retryable: error.retryable });
      trace?.end("error");
      if (ctrl.signal.aborted || draft !== this.draft) return null;
      if (isRetryable(error) && attempt === 0 && !signal) return this.performDeepReview(1);
      this.dispatch({ type: "reviewFailed", mode: "deep" });
      this.showDeepView({ type: "deepView", text, draftId: draft.id, view: deepReviewView({ review: null, questions: [], draft: text, error, provider: providerId }) });
      showFeedbackError(error, () => void this.enhance(), providerId);
      return null;
    } finally {
      trace?.end(ctrl.signal.aborted || draft !== this.draft ? "error" : "ok");
      signal?.removeEventListener("abort", abort);
      if (this.running.deep === ctrl) {
        delete this.running.deep;
        if (ctrl.signal.aborted) {
          this.dispatch({ type: "reviewCancelled", mode: "deep" });
          this.post({ type: "reviewCancelled", mode: "deep" });
        }
      }
    }
  }

  /** Posts the C5 view and keeps it, so a reloaded webview gets it again on "ready". */
  private showDeepView(message: DeepViewMessage): void {
    this.deepView = message;
    this.post(message);
  }

  private async runImprove(): Promise<void> {
    const deep = this.deep;
    // Rewrites the current text, also after edits since the review (#99).
    const text = this.text;
    if (!deep || !text.trim() || this.running.deep || this.sending) return;
    const draft = this.draft;
    const ctrl = new AbortController();
    this.running.deep = ctrl;
    this.dispatch({ type: "rewriteStarted" });
    this.post({ type: "rewriting", text });
    let trace: ReviewTrace | undefined;
    let providerId: ProviderId | undefined;
    try {
      const config = readModelConfig();
      const profile = resolveProfile(config, "deep");
      providerId = profile.provider;
      trace = this.debug.startReview({ mode: "improve", attempt: 0, prompt: text, profile });
      const provider = createProvider(profile, config, { cwd: this.workspace.root,
        trace: trace.llm({ mode: "improve", generationMethod: "cli", timeoutMs: profile.provider === "codex" ? CODEX_TIMEOUT_MS : CLAUDE_TIMEOUT_MS }) });
      const validation = provider.validateProfile(profile);
      if (!validation.ok) throw new Error(validation.message);
      const run = provider.complete;
      const qa = qaFrom((await loadDeepSession(draft.id, this.store)).questions);
      // The rewrite copies relevant facts from the project documents when the provider can carry them (#18).
      const includeCode = consentedIncludeCode(this.cfg().get<IncludeCode>("context.includeCode", "prompt-files"), this.store.consent());
      const block = provider.capabilities.supportsInstructionFiles && includeCode !== "off"
        ? await createInstructionLoader().load((vscode.workspace.workspaceFolders ?? []).map(f => f.uri.fsPath), text, readInstructionConfig(true)).catch(() => ({ text: "", files: [] }))
        : { text: "", files: [] };
      const improved = await improvePrompt(text, deep.review, qa, run, profile.model, { now: Date.now }, ctrl.signal, block.text);
      if (ctrl.signal.aborted || draft !== this.draft) return;
      if (!improved) throw new SyntaxError("Invalid rewrite JSON");
      trace.parsed(improved);
      this.improved = improved.text;
      this.dispatch({ type: "rewriteDone" });
      draft.inputTokens += improved.usage.inputTokens; draft.outputTokens += improved.usage.outputTokens; draft.costUsd += improved.usage.costUsd;
      this.post({ type: "improved", text, improved: improved.text });
      // The task holds its produced rewrites (#92).
      if (this.task && this.task.draftId === draft.id) {
        await this.tasks.recordImprovedPrompt(this.task.taskId, draft.id, improved.text)
          .catch(() => console.error("Preflight could not store the improved prompt"));
        this.task.improved = improved.text;
        this.debug.event("storage.tasks", { "prompt_preflight.task_event": "improved-prompt" }, "debug");
      }
      await this.record("review", { ...this.links(draft), reviewId: randomUUID() }, { ...profile, mode: "improve", latencyMs: improved.latency, tokens: improved.usage, cost: improved.usage.costUsd, promptVersion: improved.promptVersion, promptHash: hashPrompt(text) });
    } catch (e) {
      const error = mapError(e);
      trace?.error(e, { code: error.code, action: error.action, retryable: error.retryable });
      trace?.end("error");
      if (!ctrl.signal.aborted) {
        this.dispatch({ type: "rewriteFailed" });
        this.post({ type: "rewriteError", text, error: providerErrorMessage(error, providerId),
          action: error.action, actionLabel: ACTION_LABELS[error.action] });
        if (error.code === "provider-missing" || error.code === "auth-missing" || error.code === "quota") {
          showFeedbackError(error, undefined, providerId);
        }
      }
    }
    finally {
      trace?.end(ctrl.signal.aborted || draft !== this.draft ? "error" : "ok");
      if (this.running.deep === ctrl) delete this.running.deep;
    }
  }

  /**
   * Degraded reporting: post the fixed message and error code to the webview
   * (which clears the loading state), keep the rule analysis, and surface one
   * action. No improved prompt and no review stats on failure.
   */
  private reportError(mode: ReviewMode, text: string, error: FeedbackError, provider?: ProviderId): void {
    this.dispatch({ type: "reviewFailed", mode });
    if (mode === "quick") this.postScore(text);
    this.post({
      type: "review",
      mode,
      text,
      error: providerErrorMessage(error, provider),
      code: error.code,
      action: error.action,
      actionLabel: ACTION_LABELS[error.action],
    });
    showFeedbackError(error, () => void (mode === "deep" ? this.enhance() : this.runReview(mode)), provider);
  }

  private async send(): Promise<void> {
    if (this.sending || !this.text.trim()) return;
    this.sending = true;
    this.post({ type: "sending", busy: true });
    const text = this.text;
    const draft = this.draft;
    const revision = this.revision;
    const rules = analyzeRules(text, this.workspace.context());
    try {
      // A send is also an initialization trigger (#92): short drafts join a task here.
      await this.ensureTask(text).catch(() => console.error("Preflight could not store the task"));
      // The send gate owns freshness: with gateSending on, a stale score refreshes through the
      // quick lane within the deadline (the LLD target wiring; the quick review service's product seam).
      const gateSending = this.cfg().get<boolean>("gateSending", false);
      const sessions = new SessionService<LayeredScoreReport>(async (draftText: string, signal: AbortSignal) => {
        // performReview returns the parsed layered score; it also persists and displays it.
        return this.performReview("quick", 0, signal);
      });
      const { score, decision } = await sessions.prepare(text, rules, isFreshScore(this.score, text) ? this.score : null, {
        gateSending,
        threshold: this.cfg().get<number>("scoreThreshold", 65),
        scoreRequired: false,
      });
      const target = this.sendTarget();
      const provider = readModelConfig().provider;
      if (target === "terminal" && !cliPresent(this.cfg().get<string>(cliPathKey(provider), provider), { cwd: this.workspace.root })) {
        // #82: fail closed before spawning; the panel carries the message and the Set CLI path action.
        const missing = cliMissingError(provider);
        this.post({ type: "sendFailed", message: missing.message, action: missing.action, actionLabel: ACTION_LABELS[missing.action] });
        return;
      }
      if (decision.action === "confirm") {
        const choice = await vscode.window.showWarningMessage(decision.reasons.join(" ") + " Send anyway?", { modal: true }, "Send anyway");
        if (choice !== "Send anyway" || this.revision !== revision) return;
      }
      const session = target === "terminal" && provider === "claude" ? prepareClaudeSession(this.workspace.root, draft.id, this.log.participant) : undefined;
      const sessionId = session?.sessionId ?? null;
      const links = { ...this.links(draft), sessionId };
      const sentAt = Date.now();
      const cwd = this.workspace.root;
      let tracking = false;
      if (sessionId && cwd && this.log.enabled) {
        try { tracking = await this.usageRecovery.track(links, vscode.Uri.file(cwd).toString()); }
        catch { console.error("Preflight could not persist pending agent usage"); }
      }
      if (this.revision !== revision || this.sendTarget() !== target) {
        if (tracking) await this.usageRecovery.cancel(links.sendId).catch(() => {});
        return;
      }
      await sendPrompt(text, cwd, target, provider, sessionId ?? undefined,
          tracking ? () => { void this.captureAgentUsage(links, cwd); } : undefined, session).catch(async error => {
        if (tracking) await this.usageRecovery.cancel(links.sendId).catch(() => {});
        throw error;
      });
      this.debug.event("ui.send", {
        "prompt_preflight.send_target": target,
        "prompt_preflight.prompt_hash": hashPrompt(text),
        "prompt_preflight.prompt_chars": text.length,
        "prompt_preflight.study_log_enabled": this.log.enabled,
        "prompt_preflight.sent_anyway": decision.action === "confirm",
        "ui.send.text": text,
      }, "info");
      this.dispatch({ type: "sent" });
      this.post({ type: "sent", target, agent: provider === "codex" ? "Codex" : "Claude Code" });
      if (this.text.trim()) this.postFeedback();
      try { await this.sends.append({ id: draft.sendId, ts: new Date(sentAt).toISOString(), draftId: draft.id,
        folderUri: cwd ? vscode.Uri.file(cwd).toString() : "", text,
        promptHash: hashPrompt(text), sessionId: sessionId ?? undefined, target }); }
      catch { void vscode.window.showWarningMessage("Prompt sent, but its local send record could not be saved."); }
      await this.record("send", links, {
        target, agentUsageScope: sessionId ? "session" : null, promptHash: hashPrompt(text), promptChars: text.length, draftMs: draft.startedAt ? sentAt - draft.startedAt : 0,
        firstScore: draft.firstScore ?? null, finalScore: score?.score ?? null,
        scoreAvailable: !!score, score: score?.score ?? null, scoreSource: score ? "quick" : null,
        scoreProvider: score?.provider ?? null, scoreModel: score?.model ?? null, scoreThinkingEffort: score?.thinkingEffort ?? null,
        rubricVersion: score?.rubricVersion ?? null, scoreAgeMs: score ? Math.max(0, sentAt - Date.parse(score.scoredAt)) : null,
        sentAnyway: decision.action === "confirm", usedImprovedPrompt: draft.usedImproved, quickReviews: draft.quickReviews, deepReviews: draft.deepReviews,
        preflightInputTokens: draft.inputTokens, preflightOutputTokens: draft.outputTokens, preflightCostUsd: draft.costUsd,
        agentInputTokens: null, agentOutputTokens: null, agentCacheReadTokens: null, agentCacheCreationTokens: null, agentCostUsd: null,
      });
      // The send leaves the task, the draft, the Q&A, the review and the rewrite
      // intact (#92). Only the per-send study counters and the send id reset, in
      // place, so a running review still recognises its draft.
      draft.sendId = randomUUID();
      draft.startedAt = undefined;
      draft.firstScore = undefined;
      draft.quickReviews = 0;
      draft.deepReviews = 0;
      draft.inputTokens = 0;
      draft.outputTokens = 0;
      draft.costUsd = 0;
      draft.usedImproved = false;
      // The task keeps holding the draft as it is now.
      this.saveDraftSoon();
      await this.tasks.flush();
    } catch { void vscode.window.showErrorMessage("Could not send the prompt. Try again."); }
    finally {
      this.sending = false;
      this.post({ type: "sending", busy: false });
    }
  }

  private async captureAgentUsage(links: StudyLinks, cwd = this.workspace.root): Promise<void> {
    if (!cwd || !links.sessionId) return;
    try {
      await this.usageRecovery.track(links, vscode.Uri.file(cwd).toString());
      await this.usageRecovery.closeSession(links.sessionId);
    } catch { console.error("Preflight agent usage remains pending for recovery"); }
  }

  private html(webview: vscode.Webview): string {
    const media = (f: string) => webview.asWebviewUri(vscode.Uri.joinPath(this.extensionUri, "media", f));
    const nonce = Array.from({ length: 24 }, () => Math.floor(Math.random() * 36).toString(36)).join("");
    return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${webview.cspSource}; script-src 'nonce-${nonce}';">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<link rel="stylesheet" href="${media("panel.css")}">
<title>Prompt Preflight</title>
</head>
<body>
  <div class="score" title="Local rule checks">
    <div class="bar"><div class="fill" id="fill"></div></div>
    <span id="level" class="level">Local checks · Start typing</span>
  </div>
  <div id="dims" class="dims"></div>
  <p id="taskTitle" class="task-title" hidden></p>
  <details id="tasks" class="tasks" hidden><summary>Tasks</summary><div id="taskList" class="task-list"></div></details>
  <div class="editor">
    <div class="backdrop" id="backdrop"><div id="highlights"></div></div>
    <textarea id="prompt" aria-label="Prompt" spellcheck="false" placeholder="Feedback will update as you type&#10;&#10;Which files? What should change? How will you know it's done?"></textarea>
  </div>
  <p id="actionStatus" class="action-status" role="status" hidden></p>
  <div class="actions">
    <button id="send" title="Cmd/Ctrl+Enter">Take off</button>
    <button id="deep" class="secondary" title="Use the model to review this draft">Deep review</button>
    <button id="copy" class="secondary icon" title="Copy and keep the draft">Copy</button>
  </div>
  <div id="sendError" class="send-error" hidden></div>
  <section id="questions" hidden><h3>Suggestions</h3><ul></ul></section>
  <section id="findings" hidden><h3>Notes</h3><ul></ul></section>
  <section id="quick" hidden><h3>Quick review <span class="tag">small model</span></h3><div class="body"></div></section>
  <section id="deepOut" hidden><h3>Deep review</h3><div class="body"></div></section>
  <script nonce="${nonce}" src="${media("panel.js")}"></script>
</body>
</html>`;
  }
}

/** The CLI path setting of a provider (#82). */
function cliPathSetting(provider?: ProviderId): string {
  return provider === "codex" ? "promptPreflight.codexPath" : "promptPreflight.claudePath";
}

/**
 * User-facing feedback error surfacing (#42): one fixed message, one action,
 * no stack trace. Logs only the correlation id and the error code; never the
 * message, cause, prompt, or stderr. A missing CLI (#82) fails closed in the
 * panel only, so no popup is shown for provider-missing.
 */
export function showFeedbackError(error: FeedbackError, retry?: () => void, provider?: ProviderId): void {
  console.error(feedbackLogMessage(error, randomUUID()));
  if (error.code === "provider-missing") return;
  const label = ACTION_LABELS[error.action];
  void vscode.window.showWarningMessage(providerErrorMessage(error, provider), label).then((choice) => {
    if (choice === label) runFeedbackAction(error.action, retry, provider);
  });
}

/** Runs the one action of a feedback error, from the notification or the panel's error button. */
export function runFeedbackAction(action: FeedbackAction, retry?: () => void, provider?: ProviderId): void {
  switch (action) {
    case "open-settings":
      void vscode.commands.executeCommand("workbench.action.openSettings", "promptPreflight");
      break;
    case "set-cli-path":
      void vscode.commands.executeCommand("workbench.action.openSettings", cliPathSetting(provider));
      break;
    case "fix-permissions":
      void vscode.commands.executeCommand("workbench.action.openSettings", cliPathSetting(provider));
      break;
    case "reduce-context":
      void vscode.commands.executeCommand("workbench.action.openSettings", "promptPreflight.context.includeCode");
      break;
    case "retry":
      retry?.();
      break;
    case "dismiss":
      break;
  }
}
