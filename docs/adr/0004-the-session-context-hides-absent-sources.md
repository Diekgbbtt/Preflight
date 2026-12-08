# The session context hides absent sources, and the deep bundle loses the code outline

Status: accepted (2026-12-08, issue #119)

Ticket #119 found the session context defective for a plain draft: "the agent session (left out: nothing to include)", "the editor problems (left out: nothing to include)" and "the code outline (left out: nothing to include)". The wording contradicted itself: "left out" states an omission, "nothing to include" states absence, and the reader could not tell "not applicable" from "excluded" or "found none".

Decision 1: the session context view (`manifestRows` in `core/src/deepView.ts`) hides a source row that carries nothing and says nothing: not included with the `empty` omit reason, or included with zero tokens, and no facts either way. "Left out" stays reserved for stated omissions (`budget`, `excluded`, `unsupported`, `error`), which remain visible. A row with the `empty` reason but real facts stays visible, for example missing referenced files.

Decision 2: the symbols source leaves the deep review bundle (`extension/src/deepContext.ts`). The deep reviewer has no arbitrary code read capability: the Claude adapter runs `--tools ""` with the neutralized stdin of ADR 0001 and the empty temp spawn cwd of ADR 0002, the Codex adapter runs `--sandbox read-only` with the shell tool disabled, and the #18 decision ("Codebase access for the deep reviewer", on branch `lane-2/18-recheck`; see the lane 2 ledger) chose "selected code, chosen by Preflight, never fetched by the model". The referenced files' content already reaches the model, the outline was the lowest-priority code source and the first fragment cut under budget pressure, and the collector covered only the first file the draft referenced with `@`, a rule invisible to the user. The `languageContext` implementation stays for the #37 contract surface; the "the code outline" name stays in `SOURCE_NAMES` so reviews stored before this change still render plainly.

Decision 3: two names state what they collect. The diagnostics source is "the editor diagnostics": errors, warnings, infos and hints the editor reports for the referenced files, not only problems. The git-diff source is "the git working directory" (operator wording, 2026-12-08).

Considered options: a third display state ("none") with per-source reasons was sharper for diagnosis but adds a display grammar for facts the manifest does not carry today; per-source toggles were considered and stay out of this fix.

Consequences:

- A plain draft's session context lists only what was used and the stated omissions; the three quoted rows are gone.
- An ambiguous agent session (details `ambiguous`, `empty` reason, no facts) becomes invisible; the picker was never implemented, and the details stay the carrier for that work.
- The manifest loses the symbols entry and its tokens: `totalTokens` drops by them, the stored `contextManifestHash` changes accordingly, and the freed budget can let lower-priority sources take more room. The manifest rendering code and every other contract are unchanged; the `emptyResult` reasons, `SOURCE_PRIORITIES`, the fail-soft envelope and the privacy boundary are untouched.
