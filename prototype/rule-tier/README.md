# Rule-tier prototype (throwaway)

This directory is a throwaway prototype of the deterministic rule tier aligned to the layered rubric.
It is not production code and `core` is untouched.
The prototype makes no model calls, has no dependencies, and keeps no persistent state.

## What it does

- `rule-tier.mjs` exports `analyzeLayered(text)` and `perturbRuleState(map, mode, seed)`.
- `analyzeLayered` returns the full layered state: canonical labels by bucket, evidence, detail bands, tops from exact `deriveTops`, weighted total, level, ranked missing leaves, lexicon notes and guard flags.
- `detectors.mjs` holds deterministic per-leaf detectors built from the rubric leaf definitions, existing rule signals and paths, identifiers and component words.
- `lexicon.mjs` mirrors the 59 ambiguous-noun entries from `core/src/lexicon.ts`.
- A lexicon note fires only when its shadowed leaf is absent from the detected labels.
- A matched `absentWhen` signal adds positive evidence for the shadowed leaf.
- `trigger.mjs` mirrors the pure trigger state machine for the trigger simulation.

## Files

- `rubric-snapshot.json` - frozen copy of the v3 rubric snapshot used by the draft-map prototype.
- `signals.mjs` - throwaway copy of the rule-tier word lists and regexes.
- `rubric.mjs` - layered-rubric helpers, exact `deriveTops`, detail bands and `rankMissingLeaves`.
- `lexicon.mjs` - 59 ambiguous-noun entries, family notes and phrase matching.
- `detectors.mjs` - deterministic per-leaf detectors and lexicon evidence integration.
- `rule-tier.mjs` - `analyzeLayered`, lexicon gating, guards and `perturbRuleState`.
- `trigger.mjs` - pure trigger state machine.
- `build-demo.mjs` - tiny bundler that writes the self-contained demo from the pure modules.
- `logic-demo.html` - double-clickable self-contained logic demo.
- `eval/run-eval.mjs` - mock-only evaluation harness that reuses the draft-map fixtures by path.
- `eval/results/results.json` - raw evaluation results.

## Run

Evaluation:

```sh
node prototype/rule-tier/eval/run-eval.mjs
```

Logic demo: open `prototype/rule-tier/logic-demo.html` in a browser.
Regenerate the demo after module changes:

```sh
node prototype/rule-tier/build-demo.mjs
```

Direct use from Node:

```js
import { analyzeLayered } from "./prototype/rule-tier/rule-tier.mjs";
const result = analyzeLayered("Add a task catalog to the panel.");
```

## Design decisions recorded

1. The prototype lives in `prototype/rule-tier/` and keeps `core` untouched.
2. The output is the full layered state rather than a four-dimension score.
3. Detection uses existing rule signals plus deterministic per-leaf phrase and pattern tables derived from leaf labels, synonyms and attribute definitions.
4. Lexicon notes are gated on detected-leaf absence, and `absentWhen` signals become positive evidence for the shadowed leaf.
5. The evaluation reuses the draft-map fixtures, cascade cases, truth and gate unchanged.
6. The rules benchmark is a reported dev and held-out guardrail only, not a hard gate criterion.
7. Detector phrase tables were written from the rubric definitions before the evaluation run and were not tuned on the evaluation fixtures.

## Evaluation result

The prototype passes all six gate checks in the shared mock evaluation.
See `docs/measurements/rule-tier-2026-12-22/results.md` for the full report and caveats.
The mocked consumers still tie the baseline on improved-prompt specificity.
The rules benchmark reports high false-alarm rates on good issue reports, so the `shouldClarify` threshold needs product calibration before any production adoption.
