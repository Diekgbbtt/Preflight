/**
 * Presence check for a configured coding-agent CLI (#82), with spawn semantics:
 * an absolute or separator-containing path must exist as a file on disk, and a
 * bare name is searched on PATH the way execFile resolves it. No vscode import,
 * so core stays testable.
 */
import * as fs from "node:fs";
import * as path from "node:path";

export interface CliPresentOptions {
  /** Environment providing PATH (and PATHEXT on Windows). Defaults to process.env. */
  env?: NodeJS.ProcessEnv;
  /** Base directory for a relative path with a separator. Defaults to process.cwd(). */
  cwd?: string;
}

/** True when spawning the configured path would find an executable file. */
export function cliPresent(configuredPath: string, options: CliPresentOptions = {}): boolean {
  const value = configuredPath.trim();
  if (!value) return false;
  if (value.includes("/") || value.includes("\\") || path.isAbsolute(value)) {
    const resolved = path.isAbsolute(value) ? value : path.resolve(options.cwd ?? process.cwd(), value);
    try {
      return fs.statSync(resolved).isFile();
    } catch {
      return false;
    }
  }
  const env = options.env ?? process.env;
  const exts = process.platform === "win32"
    ? (env.PATHEXT ?? ".COM;.EXE;.BAT;.CMD").split(";")
    : [""];
  for (const dir of (env.PATH ?? "").split(path.delimiter)) {
    if (!dir) continue;
    for (const ext of exts) {
      try {
        if (fs.statSync(path.join(dir, value + ext)).isFile()) return true;
      } catch {
        // Keep searching the remaining directories.
      }
    }
  }
  return false;
}
