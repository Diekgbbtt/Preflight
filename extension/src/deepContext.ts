// Deep review context sources (#46), limited to the #18 decision: T0 and T1, no workspace search.
import * as vscode from "vscode";
import { realpath } from "node:fs/promises";
import {
  estimateTokens,
  findPromptFileRefs,
  hashPrompt,
  type Clock,
  type ContextSource,
  type Event,
  type GroundingSource,
  type ModelCapabilities,
  type SendRecord,
} from "@prompt-preflight/core";
import { createGitDiffSource, createPromptFilesSource } from "./contextSources";
import { createCodeTools } from "./codeTools";
import { createDiagnosticsSource } from "./languageContext";
import { resolvePromptFileRefs } from "./promptFiles";
import { isExcludedPath, normalizePolicyPath, redact, type IncludeCode, type IncludePolicy } from "./privacy";
import { createSessionSliceSource } from "./sessionSlice";
import { createVscodeCodeTools } from "./vscodeCodeTools";

export interface DeepContextDeps {
  folders: readonly vscode.WorkspaceFolder[];
  /** Effective value after consent (consentedIncludeCode), never the raw setting. */
  includeCode: IncludeCode;
  /** WorkspaceIndex.notes(): file names only, no code. */
  notes: string;
  sends: Array<Event<SendRecord>>;
  sendId?: string;
  clock: Clock;
  capabilities: ModelCapabilities;
  rgPath?: string;
}

/** T0 file-name notes. No code, so no consent is needed. */
function fileNamesSource(notes: string): ContextSource {
  return {
    id: "file-names",
    priority: 20,
    collect: async () =>
      notes.trim()
        ? {
            fragments: [
              {
                source: "file-names",
                priority: 20,
                content: notes,
                tokens: estimateTokens(notes),
                provenance: { kind: "prompt-file", truncated: false, chars: notes.length },
              },
            ],
          }
        : { fragments: [], omittedReason: "empty" as const },
  };
}

/**
 * The deep review sources for one draft. @ references are resolved first so the
 * same list feeds every policy (handoff "Draft input to context bundle").
 * Under includeCode "off" the code sources still run and report "excluded",
 * so the review can tell the user why its questions stay at the intent level.
 */
/** The draft's referenced files and the privacy policy for them. */
async function draftPolicy(draft: string, deps: Pick<DeepContextDeps, "folders" | "includeCode">) {
  const roots = deps.folders.map((f) => ({ uri: f.uri.toString(), fsPath: f.uri.fsPath }));
  const exists = async (fsPath: string) => {
    try {
      await vscode.workspace.fs.stat(vscode.Uri.file(fsPath));
      return true;
    } catch {
      return false;
    }
  };
  const refs = findPromptFileRefs(draft).map((r) => r.text);
  const resolved = refs.length ? (await resolvePromptFileRefs(refs, roots, exists, realpath)).files : [];
  const promptFiles = resolved.map((f) => f.path);
  const policy: IncludePolicy = { includeCode: deps.includeCode, promptFiles };
  return { resolved, promptFiles, policy };
}

export async function deepSources(draft: string, deps: DeepContextDeps): Promise<ContextSource[]> {
  const folders = [...deps.folders];
  // shortcut: git diff, code tools and the session slice use the first folder only; resolve per folder for multi-root.
  const folder = folders[0];
  const { resolved, promptFiles, policy } = await draftPolicy(draft, deps);

  const sources: ContextSource[] = [fileNamesSource(deps.notes), createPromptFilesSource({ folders, policy, draft })];
  if (!folder) return sources;

  const cwd = folder.uri.fsPath;
  const adapter = createVscodeCodeTools({ cwd, rgPath: deps.rgPath });
  const tools = createCodeTools({ protocol: adapter, textSearch: adapter, policy, cwd });
  const folderUri = folder.uri.toString();
  sources.push(
    createGitDiffSource({ folder, policy }),
    // #119: the code outline (symbols) left the deep review bundle. The model has
    // no code read capability of its own (ADR 0001, 0002, --tools "" / --sandbox
    // read-only), the referenced files' content already covers the outline, and
    // the outline was the first fragment cut under budget pressure.
    createDiagnosticsSource({ tools, policy, folderUri, openDocuments: resolved.map((f) => ({ uri: vscode.Uri.file(f.fsPath).toString(), path: f.path })) }),
    createSessionSliceSource({
      folderUri,
      sends: deps.sends,
      sendId: deps.sendId,
      promptHash: hashPrompt(draft),
      clock: deps.clock,
      capabilities: deps.capabilities,
      includeCode: deps.includeCode,
      promptFiles,
      redact,
    }),
  );
  return sources;
}

/** At most this many terms per question go to the symbol search, so a lookup stays quick. */
const MAX_LOOKUP_TERMS = 5;

/**
 * Grounded options (#16): workspace file names (never secret files), and the files that define a term.
 * Definitions come from the code tools, so the privacy policy decides which files count:
 * all files in "workspace" mode, the referenced files in "prompt-files" mode, none when code sharing is off.
 */
export function deepGrounding(draft: string, deps: Pick<DeepContextDeps, "folders" | "includeCode" | "rgPath"> & { paths: string[] }): GroundingSource {
  let policy: ReturnType<typeof draftPolicy> | undefined; // resolved once per review, not once per question
  return {
    async lookup(terms) {
      const files = deps.paths.filter((p) => !isExcludedPath(normalizePolicyPath(p)));
      const definitions = new Map<string, string[]>();
      const folder = deps.folders[0];
      if (!folder || deps.includeCode === "off") return { files, definitions };
      policy ??= draftPolicy(draft, deps);
      const cwd = folder.uri.fsPath;
      const adapter = createVscodeCodeTools({ cwd, rgPath: deps.rgPath });
      const tools = createCodeTools({ protocol: adapter, textSearch: adapter, policy: (await policy).policy, cwd });
      for (const term of terms.filter((t) => /^[A-Za-z_]\w*$/.test(t)).slice(0, MAX_LOOKUP_TERMS)) {
        const res = await tools.workspaceSymbols({ query: term });
        // A text-search fallback returns every mention; keep only lines that define the term.
        const define = new RegExp(`\\b(function|const|class|interface|type|let)\\s+${term}\\b`);
        const paths = res.fallback === "text-search"
          ? res.items.filter((m) => define.test(m.preview ?? "")).map((m) => m.path)
          : res.items.filter((s) => s.name === term).map((s) => s.path);
        const unique = [...new Set(paths.filter((p): p is string => !!p))];
        if (unique.length) definitions.set(term, unique);
      }
      return { files, definitions };
    },
  };
}
