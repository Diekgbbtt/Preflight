// Existence checks against the workspace file index, for the rule notes. The
// notes run on every keystroke, so they ask the index instead of the disk.
// Pure: no vscode import and no I/O.
import type { PathRefKind } from "@prompt-preflight/core";
import { inExcludedFolder } from "./privacy";
import { promptFilePath } from "./promptFiles";

/**
 * Whether `ref` names a file or folder in `files`, the lowercase
 * workspace-relative paths WorkspaceIndex keeps. A mention must resolve from a
 * workspace folder, as resolvePromptFileRefs resolves it; a plain path may name
 * the end of a path ("analyze.ts" for "core/src/analyze.ts"). The index cannot
 * see outside the workspace or into the folders EXCLUDE_GLOB skips, so a path
 * there counts as existing: the notes only call a file missing when it is.
 */
export function indexedPathExists(files: readonly string[], ref: string, kind: PathRefKind): boolean {
  return kind === "mention" ? mentionExists(files, ref) : plainPathExists(files, ref);
}

function mentionExists(files: readonly string[], ref: string): boolean {
  const target = promptFilePath(ref)?.toLowerCase().replace(/\/+$/, "");
  if (!target || inExcludedFolder(target)) return true;
  return files.some((f) => f === target || f.startsWith(target + "/"));
}

function plainPathExists(files: readonly string[], ref: string): boolean {
  let r = ref.toLowerCase().replace(/^\.\//, "");
  // "/api/users" is more likely a URL route than a file.
  if (r.startsWith("/") && !/\.\w+$/.test(r)) return true;
  r = r.replace(/^\/+/, "").replace(/^(\.\.\/)+/, "");
  if (inExcludedFolder(r)) return true;
  const isDir = r.endsWith("/") || !/\.\w+$/.test(r);
  r = r.replace(/\/$/, "");
  return files.some(
    (f) =>
      f === r ||
      f.endsWith("/" + r) ||
      (isDir && (f.startsWith(r + "/") || f.includes("/" + r + "/"))),
  );
}
