---
artifact: design-note
version: "1.0"
created: 2026-12-09
status: proposal
---

# Axis quality scale: a grounded design for quick-feedback comprehension

Proposal under exploration: a more granular quick-feedback axis quality scale, presented as named quality levels instead of bare numbers.

This note grounds the proposal in the current scale as implemented, the thresholds each level would carry, and the rationale found in the codebase, our measurement data, and the literature corpus.

## What the current scale is, as implemented

| Fact | Where | Value |
|---|---|---|
| Axis scale | RUBRIC_TEXT (core/src/schema.ts:18-28) | 0-20 per axis, in steps of 5, five axes, sum 0-100 |
| Output quantization | QUICK_OUTPUT_SCHEMA (schema.ts:46) | integer enum [0, 5, 10, 15, 20] per axis |
| Parser bound | parseDimensions (schema.ts:153) | finite integer, multiple of 5, range checked |
| Sum levels | levelForScore (schema.ts:67-69) | clear >= 80, needs-work >= 55, vague < 55 |
| Send gate | GatePolicy (core/src/gate.ts:15) + panel default | confirm when score < 65 |
| Anchors | RUBRIC_TEXT | every step is a countable attribute statement, e.g. context 10 = "one" attribute |

The parser bound said 0..20 in its comment but accepted 25; fixed on 2026-12-09 to `v > 20` (455 core tests pass).

### Display-layer findings that motivate this work

The quick-feedback axis row was never re-anchored to the v2 rubric.

- extension/media/panel.js:31 declares DIMS with v1 keys: target, action, scope, done.
- A v2 score carries context, changeReq, target, scope, successCriterions, so the row renders two real axes and two undefined values.
- The tooltip says `${v}/25` and the color classes use v1 thresholds (>= 25 ok, >= 15 mid), so a 20/20 v2 axis renders as "mid".

The comprehension problem is therefore not only "numbers are hard to read"; the row currently displays the wrong ontology.

The local-checks row (no score yet) maps v1 rule categories, which is ticket #90 / R6 territory and out of scope here.

## Proposal

Keep the numeric scale exactly as it is.

Add a display-only enum: one named quality level per axis step, derived from the numeric score, never emitted by the grader.

| Enum value | Threshold (exact) | Color class | Anchor reading (from RUBRIC_TEXT) |
|---|---|---|---|
| absent | 0 | (neutral text chip) | none of the axis attributes |
| thin | 5 | (neutral text chip) | one fragment only, e.g. product name only, a wish, a hope |
| partial | 10 | (neutral text chip) | one solid element, e.g. one attribute, capability only, one area without anchor |
| solid | 15 | (neutral text chip) | most of the axis, e.g. two attributes, capability plus contract, all three kinds |
| strong | 20 | (neutral text chip) | the axis fully stated, e.g. three or more attributes, all three kinds plus a pinned behaviour, a named test or check |

Rules of the design:

1. Thresholds are exact step boundaries because the parser and output schema enforce the five values; no range fuzzing is needed or allowed.
2. Labels are derived in TypeScript (a pure function of the numeric value, exported from core/src/schema.ts beside levelForScore) and posted with the score; the webview renders text, it does not re-derive.
3. Per-axis chips carry number plus label plus a tooltip with the axis anchor for that step, for example "Scope 15/20 - all three kinds addressed".
4. Traffic-light color stays on the sum bar and its level; axis chips stay neutral text.
5. Gates stay on the sum only; no per-axis gate exists, and none is implied.
6. RUBRIC_VERSION does not bump; no prompt, schema, or harness change; zero model-call cost.

## Rationale

### From the literature corpus (docs/research/five-axis-literature-corpus.md)

- REC-E9: human-LLM alignment is highest on a 0-5 grading scale. Five classes per axis is exactly that class of scale; this design adds semantics to the classes instead of resolution.
- REC-B5 (CheckEval): traceable, decidable items beat subjective Likert bands. Each label maps to a countable anchor that already exists in RUBRIC_TEXT, so the label inherits decidability rather than inventing it.
- REC-B12 and REC-B4: single pointwise scores mask run-to-run noise; judge scores compress near the top of the scale and tie often. Semantic labels communicate the ordinal meaning that raw adjacency does not, and "solid" versus "strong" keeps the 15-vs-20 distinction readable without treating it as precise.
- REC-B8: in-context label bias is directional. If the grader emitted the labels, each label would be a new biased emission surface. Deriving labels from the numeric score in UI code avoids that surface entirely.
- REC-A4: LLMs systematically under-score context. A label plus anchor tooltip prevents over-reading a 10 on context as failure; 10 on context means "one attribute present".

### From our own measurement data (out-iter7, shipped state, 11 cases x 3 identical runs x 5 axes)

- 49.1 percent of axis observations flip by at least one step between identical calls.
- 12.7 percent flip by two or more steps; the two-step flips concentrate exactly where the anchors are under-determined: scope 18 percent, successCriterions 45 percent.
- Distribution across 165 observations: 0 appears 14 times, 5 28, 10 66, 15 52, 20 5. The grader's mode is 10 and 20 is rare (3 percent).

Consequences written into the design:

- Adjacent labels flip near coin-flip frequency, so the design must not color-code axis chips; color boundaries would flip with the noise. The sum bar aggregates five axes and damps flips, which is why color stays there.
- Labels use honest wording: "strong" for 20, not "complete" or "ready", because the two top anchors are not yet arbitrated (grounding pass; R3 pending).
- The thin, frequent middle (10 at 40 percent) gets a neutral, non-failing name: "partial".

### From the codebase

- The single source of truth for step semantics is RUBRIC_TEXT; derivation in code next to levelForScore keeps one source of truth and one tested path.
- The confirm gate threshold of 65 sits inside the needs-work band (55-79): today the same level label covers both a blocked 58 and a sendable 78. The axis labels give the user the missing middle-ground reading without touching gate math.
- The rule tier still speaks the v1 ontology (0-25 four axes, core/src/analyze.ts); its panel row is ticket #90's re-anchor. This design only binds the model-score row, so the two ontologies do not collide in the same row after the DIMS fix.

## Alternatives considered and rejected

| Alternative | Why rejected |
|---|---|
| Grader emits the enum label | New biased emission surface (REC-B8), schema and prompt change, rubric version bump, label-vs-number drift to validate, model cost |
| Half-step granularity (0-20 continuous) | Refuted by measurement: 49 percent one-step flips mean half-steps are pure noise (also REC-B12) |
| Three labels only (bad, partial, good) | Loses the anchor semantics that RUBRIC_TEXT already defines; 15 and 20 differ by a real anchor ("all three kinds" vs "plus a pinned behaviour") |
| Traffic-light colors per axis chip | Chip color would flip at boundaries in about half of identical re-runs; the sum bar is the robust color carrier |
| Renaming axes in the row | Orthogonal; the row must first show the correct five keys (bug above) |

## Implementation sketch (not yet applied)

1. core/src/schema.ts: export `AXIS_QUALITY_LABELS` and `axisQualityFor(value: 0|5|10|15|20): AxisQuality` beside levelForScore; unit tests for the five values and rejection outside them.
2. extension/src/panel.ts: when posting the score message, attach per-axis labels from the helper.
3. extension/media/panel.js: replace DIMS with the five v2 keys and labels; render number + label chips; tooltip text per axis step; remove the /25 and 25/15 v1 thresholds.
4. e2e: one assertion that a scored draft renders five chips with labels and no "undefined".

## Open questions

1. Label wording: absent, thin, partial, solid, strong is one candidate; product voice decides.
2. Whether the local-checks row adopts the same five-axis vocabulary now or waits for ticket #90.
3. Whether the tooltip should carry the full anchor sentence or a compressed version.

*Grounded on: core/src/schema.ts, core/src/gate.ts, core/src/analyze.ts, extension/src/panel.ts, extension/media/panel.js, out-iter7 run data, and docs/research/five-axis-literature-corpus.md.*
