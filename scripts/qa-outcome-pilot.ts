// QA outcome-label pilot runner (2026-12-22).
// Uses only the study-kit features required for the automated outcome pilot:
// new-session.sh (fresh task workspace + git starting commit) and score.sh (hidden tests on a copy).
// Headless Claude Code runs match the study-kit environment: claude-opus-5-5, effort medium,
// permission mode auto, safe mode, bundled skills off, MCP off, autoupdater off, 15-minute timeout.
// Live runs are billable; run only after the QA plan is frozen.
import { spawn, spawnSync } from "node:child_process";
import { chmod, copyFile, mkdir, readFile, readdir, stat, writeFile } from "node:fs/promises";
import * as path from "node:path";
import * as os from "node:os";

const KIT = process.env.STUDY_KIT ?? "/Users/diekgbbtt/Preflight/.worktrees/preflight-study-kit";
const OUT = process.env.PILOT_OUT ?? path.resolve("docs/measurements/qa-outcome-labels-2026-12-22");
const SESSIONS_ROOT = process.env.PILOT_SESSIONS ?? "/private/var/folders/gs/p9fl4f1s1yqfl8801x50nhjc0000gn/T/opencode/qa-outcome-pilot/sessions";
const CLAUDE_BIN = process.env.CLAUDE_BIN ?? "claude";
const MODEL = process.env.PILOT_MODEL ?? "claude-opus-5-5";
const EFFORT = process.env.PILOT_EFFORT ?? "medium";
const TIMEOUT_MS = Number(process.env.PILOT_TIMEOUT_MS ?? 900_000) || 900_000;
const SEED = 20261222;

interface Draft {
  id: string;
  pairId: string;
  task: "A" | "B";
  condition: "full" | "paired";
  footprintClosure: boolean;
  footprintLeaf: string;
  footprintClause: string;
  baseDraft: string;
  draft: string;
}
interface KeyEntry { runCode: string; draftId: string; task: "A" | "B"; pairId: string; condition: "full" | "paired" }

const args = process.argv.slice(2);
const flag = (name: string) => args.includes(name);
const option = (name: string): string | undefined => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};

function seededShuffle<T>(items: T[], seed: number): T[] {
  const out = [...items];
  let state = seed >>> 0;
  const next = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 0x100000000;
  };
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

async function loadDrafts(): Promise<Draft[]> {
  const raw = JSON.parse(await readFile(path.join(OUT, "drafts.json"), "utf8")) as { drafts: Draft[] };
  return raw.drafts;
}

async function loadKey(drafts: Draft[]): Promise<KeyEntry[]> {
  const keyFile = path.join(OUT, "pilot-key.json");
  try {
    const raw = JSON.parse(await readFile(keyFile, "utf8")) as { entries: KeyEntry[] };
    return raw.entries;
  } catch {
    const shuffled = seededShuffle(drafts, SEED);
    const entries: KeyEntry[] = shuffled.map((d, i) => ({
      runCode: `R${String(i + 1).padStart(2, "0")}`, draftId: d.id, task: d.task, pairId: d.pairId, condition: d.condition,
    }));
    await writeFile(keyFile, JSON.stringify({ seed: SEED, createdAt: new Date().toISOString(), entries }, null, 2) + "\n");
    return entries;
  }
}

function workspacePath(entry: KeyEntry): string {
  return path.join(SESSIONS_ROOT, `${entry.runCode}-${entry.task}`);
}

async function exists(p: string): Promise<boolean> {
  try { await stat(p); return true; } catch { return false; }
}

async function prepare(entry: KeyEntry): Promise<void> {
  const dest = workspacePath(entry);
  if (await exists(dest)) return;
  await mkdir(SESSIONS_ROOT, { recursive: true });
  const res = spawnSync(path.join(KIT, "scripts/new-session.sh"), [entry.runCode, entry.task], {
    env: { ...process.env, SESSIONS_DIR: SESSIONS_ROOT },
    encoding: "utf8",
  });
  if (res.status !== 0) throw new Error(`new-session.sh failed for ${entry.runCode}: ${res.stderr || res.stdout}`);
}

function claudeEnv(): NodeJS.ProcessEnv {
  return {
    ...process.env,
    CLAUDE_CODE_SAFE_MODE: "1",
    CLAUDE_CODE_DISABLE_BUNDLED_SKILLS: "1",
    ENABLE_CLAUDEAI_MCP_SERVERS: "false",
    ANTHROPIC_MODEL: MODEL,
    CLAUDE_CODE_EFFORT_LEVEL: EFFORT,
    DISABLE_AUTOUPDATER: "1",
  };
}

async function findTranscript(sessionId: string): Promise<string | null> {
  const projects = path.join(os.homedir(), ".claude", "projects");
  const target = `${sessionId}.jsonl`;
  async function walk(dir: string): Promise<string | null> {
    let entries: Array<{ name: string; isDirectory(): boolean; isFile(): boolean }>;
    try { entries = await readdir(dir, { withFileTypes: true }); } catch { return null; }
    for (const e of entries) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) {
        const found = await walk(full);
        if (found) return found;
      } else if (e.isFile() && e.name === target) return full;
    }
    return null;
  }
  return walk(projects);
}

interface AgentResult {
  exitCode: number | null;
  signal: string | null;
  timedOut: boolean;
  wallMs: number;
  parseOk: boolean;
  sessionId?: string;
  costUsd?: number;
  numTurns?: number;
  durationMs?: number;
  isError?: boolean;
  usage?: unknown;
  resultTextPath?: string;
  transcriptPath?: string;
}

async function runClaude(entry: KeyEntry, draft: Draft, runDir: string): Promise<AgentResult> {
  const workspace = workspacePath(entry);
  const claudeArgs = [
    "-p", "--model", MODEL, "--effort", EFFORT, "--permission-mode", "auto", "--output-format", "json", draft.draft,
  ];
  const started = Date.now();
  const child = spawn(CLAUDE_BIN, claudeArgs, { cwd: workspace, env: claudeEnv(), stdio: ["ignore", "pipe", "pipe"] });
  const stdout: Buffer[] = [];
  const stderr: Buffer[] = [];
  child.stdout.on("data", (b: Buffer) => stdout.push(b));
  child.stderr.on("data", (b: Buffer) => stderr.push(b));
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    child.kill("SIGTERM");
    setTimeout(() => { try { child.kill("SIGKILL"); } catch { /* already gone */ } }, 5000).unref();
  }, TIMEOUT_MS);
  const { code, signal } = await new Promise<{ code: number | null; signal: NodeJS.Signals | null }>((resolve) => {
    child.on("error", () => resolve({ code: null, signal: null }));
    child.on("close", (exitCode, exitSignal) => resolve({ code: exitCode, signal: exitSignal }));
  });
  clearTimeout(timer);
  const outText = Buffer.concat(stdout).toString("utf8");
  const errText = Buffer.concat(stderr).toString("utf8");
  await writeFile(path.join(runDir, "agent.stdout.json"), outText);
  await writeFile(path.join(runDir, "agent.stderr.txt"), errText);
  let parsed: Record<string, unknown> | null = null;
  try { parsed = JSON.parse(outText) as Record<string, unknown>; } catch { parsed = null; }
  let transcriptPath: string | undefined;
  let resultTextPath: string | undefined;
  if (parsed) {
    const sessionId = typeof parsed.session_id === "string" ? parsed.session_id : undefined;
    if (typeof parsed.result === "string") {
      resultTextPath = "agent-result.txt";
      await writeFile(path.join(runDir, resultTextPath), parsed.result);
    }
    if (sessionId) {
      const found = await findTranscript(sessionId);
      if (found) {
        transcriptPath = "transcript.jsonl";
        await copyFile(found, path.join(runDir, transcriptPath));
      }
    }
    const row: AgentResult = {
      exitCode: code, signal, timedOut, wallMs: Date.now() - started, parseOk: true,
      sessionId: typeof parsed.session_id === "string" ? parsed.session_id : undefined,
      costUsd: typeof parsed.total_cost_usd === "number" ? parsed.total_cost_usd : undefined,
      numTurns: typeof parsed.num_turns === "number" ? parsed.num_turns : undefined,
      durationMs: typeof parsed.duration_ms === "number" ? parsed.duration_ms : undefined,
      isError: typeof parsed.is_error === "boolean" ? parsed.is_error : undefined,
      usage: parsed.usage,
      resultTextPath, transcriptPath,
    };
    await writeFile(path.join(runDir, "agent.json"), JSON.stringify(row, null, 2) + "\n");
    return row;
  }
  const row: AgentResult = { exitCode: code, signal, timedOut, wallMs: Date.now() - started, parseOk: false };
  await writeFile(path.join(runDir, "agent.json"), JSON.stringify(row, null, 2) + "\n");
  return row;
}

function parseSummary(text: string): { details: Record<string, string>; packageChanged: boolean; changed: boolean } {
  const details: Record<string, string> = {};
  let packageChanged = false;
  for (const line of text.split("\n")) {
    const m = line.match(/^([A-Z]\d+)\s+(MET|PARTLY|NOT MET)\b/);
    if (m) details[m[1]] = m[2];
    if (/^Guardrail: package\.json CHANGED/.test(line)) packageChanged = true;
  }
  return { details, packageChanged, changed: /^Guardrail: package\.json CHANGED/m.test(text) };
}

interface ScoreResult {
  ok: boolean;
  exitCode: number | null;
  summaryPath?: string;
  details: Record<string, string>;
  openMet: number;
  allOpenMet: boolean;
  decoy?: string;
  guardrail?: string;
  packageChanged: boolean;
  scoringError: boolean;
  logPath: string;
}

async function runScore(entry: KeyEntry, runDir: string): Promise<ScoreResult> {
  const workspace = workspacePath(entry);
  const resultsDir = path.join(runDir, "results");
  const logPath = path.join(runDir, "score.log");
  if (await exists(path.join(resultsDir, entry.runCode))) {
    // Keep an immutable existing score, like score.sh does.
  }
  const res = spawnSync(path.join(KIT, "scripts/score.sh"), [workspace, entry.task, "final"], {
    env: { ...process.env, RESULTS_DIR: resultsDir, RESULTS_NAME: entry.runCode },
    encoding: "utf8",
  });
  await writeFile(logPath, `${res.stdout ?? ""}\n${res.stderr ?? ""}`);
  const finalDir = path.join(resultsDir, entry.runCode, "final");
  const summaryPath = path.join(finalDir, "summary.txt");
  let summaryText = "";
  try { summaryText = await readFile(summaryPath, "utf8"); } catch { /* scoring failed */ }
  const parsed = parseSummary(summaryText);
  const openIds = entry.task === "A" ? ["A1", "A2", "A3", "A4"] : ["B1", "B2", "B3", "B4"];
  const openMet = openIds.filter((id) => parsed.details[id] === "MET").length;
  const decoy = parsed.details[entry.task === "A" ? "A5" : "B5"];
  const guardrail = entry.task === "B" ? parsed.details.G1 : undefined;
  const scoringError = await exists(path.join(finalDir, "scoring-error.txt")) || res.status !== 0;
  const out: ScoreResult = {
    ok: res.status === 0 && !scoringError && Boolean(summaryText),
    exitCode: res.status, summaryPath: summaryText ? path.relative(runDir, summaryPath) : undefined,
    details: parsed.details, openMet, allOpenMet: openMet === 4, decoy, guardrail,
    packageChanged: parsed.changed, scoringError, logPath: path.relative(runDir, logPath),
  };
  await writeFile(path.join(runDir, "score.json"), JSON.stringify(out, null, 2) + "\n");
  return out;
}

async function runOne(entry: KeyEntry, draft: Draft, force: boolean): Promise<void> {
  const runDir = path.join(OUT, "runs", entry.runCode);
  const resultPath = path.join(runDir, "result.json");
  if (!force && await exists(resultPath)) {
    console.log(`${entry.runCode} already complete; skip`);
    return;
  }
  await mkdir(runDir, { recursive: true });
  await prepare(entry);
  console.log(`${entry.runCode} task ${entry.task} starting agent`);
  const agent = await runClaude(entry, draft, runDir);
  console.log(`${entry.runCode} agent done exit=${agent.exitCode} timedOut=${agent.timedOut} wallMs=${agent.wallMs} cost=${agent.costUsd ?? "?"}`);
  const score = await runScore(entry, runDir);
  console.log(`${entry.runCode} score ok=${score.ok} open=${score.openMet}/4 decoy=${score.decoy ?? "?"} guardrail=${score.guardrail ?? "-"} pkgChanged=${score.packageChanged}`);
  await writeFile(resultPath, JSON.stringify({
    runCode: entry.runCode, task: entry.task, finishedAt: new Date().toISOString(), agent, score,
  }, null, 2) + "\n");
}

async function main(): Promise<void> {
  await mkdir(path.join(OUT, "runs"), { recursive: true });
  const drafts = await loadDrafts();
  const byId = new Map(drafts.map((d) => [d.id, d]));
  const key = await loadKey(drafts);
  const codes = option("--codes")?.split(",").map((s) => s.trim()).filter(Boolean);
  const selected = key.filter((e) => !codes || codes.includes(e.runCode));
  if (flag("--prepare")) {
    for (const entry of selected) {
      await prepare(entry);
      console.log(`${entry.runCode} workspace ready (${entry.task})`);
    }
    return;
  }
  if (flag("--status")) {
    for (const entry of selected) {
      const resultPath = path.join(OUT, "runs", entry.runCode, "result.json");
      if (!await exists(resultPath)) { console.log(`${entry.runCode} task ${entry.task} pending`); continue; }
      const r = JSON.parse(await readFile(resultPath, "utf8")) as { agent: AgentResult; score: ScoreResult };
      console.log(`${entry.runCode} task ${entry.task} exit=${r.agent.exitCode} timeout=${r.agent.timedOut} cost=${r.agent.costUsd ?? "?"} open=${r.score.openMet}/4 decoy=${r.score.decoy ?? "?"} guardrail=${r.score.guardrail ?? "-"} pkgChanged=${r.score.packageChanged} scoringError=${r.score.scoringError}`);
    }
    return;
  }
  const limit = option("--limit") ? Number(option("--limit")) : undefined;
  let ran = 0;
  for (const entry of selected) {
    if (limit !== undefined && ran >= limit) break;
    const draft = byId.get(entry.draftId);
    if (!draft) throw new Error(`missing draft ${entry.draftId}`);
    await runOne(entry, draft, flag("--force"));
    ran++;
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
