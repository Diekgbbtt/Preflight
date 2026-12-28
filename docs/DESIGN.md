# Prompt evaluation cascade design

This is the source design document for the formulas, algorithms, training, calibration and data contracts of the prompt evaluation cascade.
The code is authoritative.
Update this document with the code when a contract changes.
The low-level flow diagrams are in [LLD.md](LLD.md).
The architecture summary is in [ARCHITECTURE.md](ARCHITECTURE.md).
The user-facing behaviour is in [USAGE.md](USAGE.md).
The glossary is in [CONTEXT.md](../CONTEXT.md).

## System overview

Preflight has two review levels and one separate rewrite action.

1. **Quick review** runs locally in a VS Code worker thread.
   It uses MiniLM-L6-v2 q8 embeddings and 49 linear heads.
   It makes no model call and no network call.
   It is the only producer of the quick score.
2. **Deep review** is an explicit model call.
   It receives the draft, context, prior Q&A, the fresh quick score and the ranked missing-leaf attributes.
   It returns issues, questions, assumptions and `ready`.
   It never scores the draft.
3. **Improve prompt** is a separate explicit model call.
   It rewrites the draft from the current deep review, recorded Q&A and optional project instructions.
   It never receives the review rubric.

The deterministic rule tier runs local checks on each edit.
It supplies findings and questions to the send gate.
It does not produce the quick score.
The panel does not fall back to the rule tier when the learned worker fails.
A worker failure clears the quick score and shows `Quick score · Unavailable`.
The accepted layered-rule migration in ADR 0005 is not implemented in `core/src/analyze.ts`.
The legacy `analyze()` path keeps the four-dimension Target, Action, Scope and Done score for the legacy hook.
The extension calls `analyzeRules()`, which keeps findings and questions and drops the score.

## Flow

```mermaid
flowchart TB
  subgraph Local["Local, no model call"]
    P[PromptPanel] --> AR[analyzeRules]
    AR --> SG[Send gate findings]
    P --> TC[LearnedTierClient]
    TC --> W[Worker thread]
    W --> SP[Part splitter]
    SP --> ML[MiniLM-L6-v2 q8 encoder]
    ML --> HD[49 linear heads]
    HD --> RB[Layered rubric score and missing-leaf ranking]
  end
  subgraph Model["Explicit model calls"]
    P --> DR[Deep review]
    DR --> CA[Context assembler, instructions, stored questions]
    DR --> DP[buildDeepPrompt]
    DP --> MP[Model provider CLI]
    MP --> DRes[DeepReview: issues, questions, assumptions, ready]
    P --> IM[Improve prompt]
    IM --> MP
    MP --> IRes[ImprovedPrompt]
  end
  RB --> QS[LayeredScoreReport]
  RB --> MLA[missingLeafAttributes]
  QS --> DR
  MLA --> DR
  QS --> SG
  SG --> SEND[Send handoff]
  DRes --> UI[Deep review view]
  DRes --> IM
```

## Layered rubric

The rubric lives in `core/src/rubric.ts`.
The rubric version is `RUBRIC_VERSION` in `core/src/schema.ts`.
The leaf definitions use the validated v4 definitions.
The v4 definition text is in [leaf-attribute-redefinitions-v4-proposal.md](research/leaf-attribute-redefinitions-v4-proposal.md).
Its production-activation rejection is historical and is superseded by ADR 0010.

The structure has 3 tops, 6 scored details and 40 leaf attributes.

| Top | Detail groups | Weight |
|---|---|---:|
| `context` | `systemContext`, `taskContext` | 25 |
| `changeReq` | `functional`, `target`, `consequents` | 50 |
| `successCriterions` | proof labels | 25 |

`nonFunctional` is a scored detail and does not enter a top.
The proof labels live in `PROOF_LEAVES`.
A non-conditional leaf counts whether it is present or absent.
A conditional leaf is stated-only: absence neither helps nor hurts.

### Detail scores

Each detail score is 0, 5, 10, 15 or 20.

| Detail | Score rule |
|---|---|
| `systemContext` | 0 leaves -> 0; 1 -> 10; 2 -> 15; 3 or more -> 20 |
| `taskContext` | 0 leaves -> 0; 1 -> 10; 2 -> 15; 3 or more -> 20 |
| `nonFunctional` | 0 leaves -> 0; 1 -> 10; 2 -> 15; 3 or more -> 20 |
| `functional` | Without `Capability`: 0 leaves -> 0, any other count -> 5. With `Capability`: 0 obligations -> 10; 1 or 2 obligations -> 15; 3 or more -> 20 |
| `target` | 0 leaves -> 0; `Integration point or new-code bound` plus `Surface` -> 20; `Surface` plus `What changes there` -> 15; `Integration point or new-code bound` alone -> 15; `Surface` alone -> 10; otherwise -> 5 |
| `consequents` | 0 -> 0; 1 -> 5; 2 -> 10; 3 -> 20 when `Named cross-component consequence` is present, otherwise 15; 4 or more -> 20 |

### Top scores

Top scores are 0, 5, 10, 15 or 20.

- `context`: 0 leaves across `systemContext` and `taskContext` -> 0; 1 -> 10; 2 -> 15; 3 or more -> 20.
- `changeReq`: count the three grounds below.
  Each ground contributes 1.
  0 grounds -> 0; 1 -> 10; 2 -> 15; 3 -> 20.
  Ground 1 is `Capability` plus at least one other `functional` leaf.
  Ground 2 is `Surface` plus `What changes there`.
  Ground 3 is any of `Named cross-component consequence`, `Decision settled or delegated`, `Work order`, `Rollback or migration path` or `Priority among asks`.
- `successCriterions`: 0 proof labels -> 0; two or more proof labels or `Named test or check` -> 20; otherwise -> 15.

The model quick reply parser keeps the count cross-check in `crossCheckTops`.
One step of drift between a reported top and the count-derived band is flagged as `flag`.
More than one step is rejected as `reject` and yields no score.
The local learned tier derives labels, details and tops directly and reports `{ status: "ok" }`.

### Weighted score

The quick score is 0 to 100:

```text
total = round_half_up((context + 2 * changeReq + successCriterions) * 1.25)
```

Levels are `clear` at 80 or more, `needs-work` at 55 to 79 and `vague` below 55.
The send confirmation threshold is the separate `scoreThreshold` setting, default 65.

## Quick review algorithm

The quick review runs in `extension/src/learned/worker.ts`.
The worker loads pinned assets from `assets/learned-tier/`.
It spawns lazily on the first request and disposes on deactivation.
The panel triggers it after 4 initial words, or after a change of at least 3 words, with a 1,200 ms debounce.
A response is discarded when the draft text or prompt hash has changed.
A failed response clears the score.
There is no rule-tier fallback for the quick score.
The older model quick request in `core/src/quick.ts` remains experimental; the active panel does not call it.

### 1. Draft part splitter

`splitDraftParts()` in `core/src/learned/parts.ts` splits the draft into parts.
It splits at line breaks and at terminal punctuation `.`, `!`, `?` and `;` when the next character is whitespace or the end of the text.
A decimal number such as `2.5` stays intact.
Each part is trimmed and gets a stable id `p1` to `pN`, a text and exact 0-based `start`/`end` offsets.

### 2. Embedding

`MinilmEncoder` in `core/src/learned/minilm.ts` tokenizes each part with a self-contained BERT WordPiece tokenizer.
The tokenizer caps input at 512 tokens and 100 characters per word.
The encoder is `Xenova/all-MiniLM-L6-v2` q8.
It has 6 layers, 12 attention heads, hidden size 384, intermediate size 1,536 and head dimension 32.
Weights are int8 with per-tensor scales.
Biases and layer norms are float32.
The forward pass uses LayerNorm, multi-head self-attention, GELU feed-forward blocks and residual connections.
Token states are mean-pooled over the sequence and L2-normalized into one 384-dimensional vector per part.
The runtime is pure TypeScript over Brotli-compressed pinned assets.
The asset manifest records the source model, tokenizer and shallow-head hashes.
A bounded part cache keeps up to 64 normalized vectors and clears on dispose.
The cache key is a normalized-content FNV-1a hash.

### 3. Linear heads and parent priors

There are 49 binary logistic-regression heads: 3 for tops, 6 for details and 40 for leaves.
For head `h` and part embedding `e`:

```text
z_h = b_h + w_h . e
p_h = sigmoid(z_h) = 1 / (1 + exp(-z_h))
```

Leaf logits are gated by their parent detail and top logits:

```text
z'_leaf = z_leaf + alpha_detail * z_detail + alpha_top * z_top
p'_leaf = sigmoid(z'_leaf)
```

The current policy is:

- `alpha_detail = 0.50`
- `alpha_top = 0.15`
- global leaf threshold `0.65`
- per-leaf threshold overrides from `0.30` to `0.90`
- detail threshold `0.60`
- top threshold `0.45`

For the proof bucket, `z_detail` is 0.
For `nonFunctional` leaves, `z_top` is 0 because `nonFunctional` has no top.
A leaf fires when `p'_leaf` reaches its threshold for that leaf.
A detail or top is present when its own probability reaches its threshold.
Part confidence is the smallest adjusted probability among its fired leaves.
An empty prediction has confidence 0.
The draft model confidence is the smallest part confidence, or 0 when the draft has no parts.
The weights, biases, policy and model hash live in `assets/learned-tier/shallow-heads.json`.

### 4. Training and calibration

The v4 corpus has 10,073 rows over 31 domains.
The domain split is 6,824 training rows, 1,625 calibration rows and 1,624 held-out test rows.
The training pipeline uses binary cross entropy on multi-label targets.
Conditional leaves use three states: present, absent or masked when the parent detail has no stated leaf.
Positive classes are class-weighted.
Mini-batch Adam uses deterministic seed `20261223`, batch size 64, learning rate `0.03`, 40 epochs and decoupled L2 `1e-4`.
The L2 value is selected by calibration leaf macro F1.
Per-leaf thresholds are selected on the calibration split by F-beta 2 (`beta = 2`, recall-leaning) over a `0.15` to `0.90` grid.
The model has 18,865 float32 parameters: `49 * 384` weights plus 49 biases.
The training metadata and raw artifacts are not stored in the trimmed runtime JSON artifact.
They live on the experiment branches named in the measurement summaries.
The v4 measurement summary is [learned-tier-v4-relabel-2026-12-24](measurements/learned-tier-v4-relabel-2026-12-24/results.md).
The raw artifacts for that summary are on branch `feat/draft-map-shallow-heads` at commit `c8b0da0`.
The thin runtime measurement summary is [learned-tier-thin-runtime-2026-12-28](measurements/learned-tier-thin-runtime-2026-12-28/results.md).
The raw artifacts for that summary are on branch `feat/thin-learned-tier` at commit `60a98d6`.

### 5. Missing-leaf ranking

`rankMissingLeaves()` in `core/src/learned/engine.ts` ranks missing leaves for the deep review queue.

Missing leaves are split into two groups:

1. non-conditional leaves first;
2. conditional leaves and every `nonFunctional` leaf second.

Within each group, the rank is greedy.
After a leaf is picked, it is added virtually to the leaf set before the next comparison.
For each remaining candidate, the algorithm computes:

```text
missingProbability = 1 - p_present
counterfactualTops = deriveTops(labels plus the candidate leaf)
counterfactualFloor = min(top / weight) over context 25, changeReq 50, successCriterions 25
counterfactualScore = weightedTotal(counterfactualTops) / 100
priority = 0.5 * missingProbability + 0.5 * counterfactualFloor
balanced = 0.5 * counterfactualFloor + 0.5 * counterfactualScore
```

`p_present` is the maximum gated probability observed for the leaf across the draft parts, or 0 when no part scored it.
Ties go to higher `balanced`, then lower detail score, then canonical rubric order.
The rank is 1-based and continuous across both groups.

Each ranked entry carries:

- `rank`
- `detail`
- `leaf`
- `top` or `null`
- `topScore`, `topWeight`, `normalizedTop`, `weakness` or `null`
- `detailScore`
- `conditional`
- `missingProbability`, `priority`, `counterfactualFloor`, `counterfactualScore`
- `targetSentences[]`

### 6. Target sentences

For every part and every canonical leaf, the engine checks whether the leaf is absent and its gated probability reaches half the leaf threshold.
The constant is `TARGET_SENTENCE_FLOOR_RATIO = 0.5`.
A qualifying part text is added to that leaf's `targetSentences`.
Each leaf head reads the same part vector independently.
One part sentence can therefore appear in the target sentences of several missing leaves.

### 7. Quick trigger and response contract

`PromptPanel` starts a quick run after 4 initial words or a 3-word change from the last completed word count.
The debounce is 1,200 ms.
The previous score stays visible while a new run is pending.
A response is used only when the draft text and prompt hash still match.
A stale response is discarded.
A worker failure clears the score.
The optional send gate refreshes a stale or missing score through the same local worker inside an 8-second deadline.
The worker returns `LearnedQuickMap`.
The panel turns it into `LayeredScoreReport` with:

- `dimensions`: 3 tops;
- `details`: 6 details;
- `labels`: labels by bucket;
- `score`, `level`, `confidence`;
- `provider: "local"`, `model: modelId`, `thinkingEffort: "none"`;
- `rubricVersion`, `promptHash`, `scoredAt`;
- `crossCheck: { status: "ok" }`;
- empty `issues` and `questions`.

## Deep review algorithm and contract

The deep review runs through `deepFeedback()` in `core/src/deepFeedback.ts` and `buildDeepPrompt()` in `core/src/deepPrompt.ts`.
The prompt version is `DEEP_PROMPT_VERSION` in `core/src/deepPrompt.ts`.
An empty draft returns one stored question and makes no model call.

The system prompt order is:

1. role;
2. process decision order;
3. project instruction block, when non-empty;
4. JSON reply schema;
5. rules and edge cases;
6. examples.

The user message order is:

1. `<manifest>`;
2. `<workspace>`;
3. `<session>`;
4. `<qa>`;
5. `<quick-score>`;
6. `<missing-leaf-attributes>`;
7. `<draft>`.

Empty optional sections are omitted.
The deep prompt never sends the review rubric.
`<missing-leaf-attributes>` is the authoritative ranked queue.
Each entry has a `detail / leaf` header and either its draft sentences or `(no matching draft sentence)`.

The process is:

1. Read the ranked queue and keep its order.
   Do not re-rank it with weights, detail scores, rubric definitions or a checklist.
   When the queue is absent, use `<quick-score>` only to choose the weakest weighted top and its highest-impact gap.
2. For each listed attribute in order, check the draft, workspace, session, Q&A and instructions.
   Judge qualitatively whether the attribute is sufficiently specified for the coding agent.
   Do not use keyword matching or a fixed count.
   Mark settled attributes as sufficiently specified and never re-ask them.
   Skip only attributes that do not apply to this change.
3. Walk the queue sequentially and fill the question batch.
   Start with the first unresolved applicable attribute.
   Ask the questions needed for that attribute.
   If fewer than three questions are needed, continue to the next unresolved applicable attribute in rank order and use the remaining slots.
   Stop when the question list reaches three entries or the queue has no unresolved applicable entry.
   One review can therefore address one, two or three attributes.
   An attribute can receive multiple questions in one review and follow-up questions across reviews.
4. Use draft sentences as draft evidence only, never as settled evidence.
   Quote exact draft text only when it applies; otherwise use an empty quote.
   Never question a detail that does not apply.
   Never re-ask what Q&A or instructions settle.
5. Close the review with empty `issues`, empty `questions`, empty `assumptions` and `ready: true` when every entry is sufficiently specified or not applicable.
   Do not invent gaps to fill a quota.
6. Do the engineering check for concrete technical facts that the material leaves open.

The reply contract `DeepReview` has:

- `issues[{ quote, problem, suggestion }]`, at most 3;
- `questions[{ question, why, options[] }]`, at most 3 entries per review, each with at most 3 options;
- `assumptions[]`, at most 5;
- `ready`;
- `usage`, `latency`, `promptVersion`.

Deep review stores a `DeepReviewRecord` with `draftId`, `promptHash`, optional `sessionId`, `contextManifest` and optional `sessionSlice`.
Each question is stored in `questions.jsonl`.
Answers, skips, amendments and deletions are later events with the same question id.
`qaFrom()` sends only current answered or skipped questions and omits untouched or deleted questions.
An amendment carries the fixed amendment note and replaces the earlier answer.

## Improve prompt contract

`buildImprovedPromptRequest()` in `core/src/review.ts` builds the separate rewrite request.
It receives the draft, latest deep review, current Q&A and optional instruction text.
It never receives the review rubric.
The reply is `{ improvedPrompt }`.
It returns `ImprovedPrompt` with `text`, `usage`, `latency` and `promptVersion`.
The draft changes only when the user clicks **Use this prompt**.

## Send gate

The panel runs `analyzeRules()` on the draft and owns a `SessionService` with `GatePolicy`.
With `gateSending` off, send proceeds without confirmation.
With `gateSending` on, the panel confirms when the fresh quick score is below `scoreThreshold` (default 65), when the score is absent and required, or when local findings remain.
The panel passes `scoreRequired: false`; an absent or failed quick score confirms on local warnings alone and never blocks send.
A stale quick score refreshes through the local worker inside an 8-second deadline.
Text edited while a confirmation dialog is open is not sent as the previously approved draft.

## Data contracts

| Contract | Fields and meaning |
|---|---|
| Quick trigger -> quick worker | `text` after 4 initial words or a 3-word delta and a 1,200 ms debounce |
| Quick worker -> panel | `LearnedQuickMap`: `promptHash`, `rubricVersion`, `parts[]`, `labels`, `details`, `tops`, `score`, `level`, `evidence[]`, `missing[]`, `modelId`, `modelDtype`, `modelHash`, `modelConfidence`, `provider.latencyMs` |
| Panel quick report | `LayeredScoreReport`: `dimensions`, `details`, `labels`, `score`, `level`, `confidence`, `provider`, `model`, `thinkingEffort`, `rubricVersion`, `promptHash`, `scoredAt`, `crossCheck`, `issues`, `questions` |
| Quick review -> deep review | `quickScore = { context, changeReq, successCriterions, score }` and `missingLeafAttributes = [{ detail, leaf, sentences[] }]` in rank order, with empty sentence lists kept |
| Deep review -> deep UI | `DeepReview`: `issues[]`, `questions[]`, `assumptions[]`, `ready`, `usage`, `latency`, `promptVersion` |
| Answers -> next deep review | Persisted question events; `qaFrom()` sends current answered or skipped questions only |
| Deep review -> improve prompt | Draft, latest `DeepReview`, current Q&A and optional instructions; no rubric |
| Improve prompt -> UI | `{ improvedPrompt }` parsed into `ImprovedPrompt` |

## Runtime assets and provenance

The runtime assets are `assets/learned-tier/minilm-l6-v2-q8.bin.br`, `assets/learned-tier/minilm-l6-v2-vocab.txt.br`, `assets/learned-tier/shallow-heads.json` and `assets/learned-tier/manifest.json`.
The manifest pins every asset hash and the source hashes.
The extension build copies and verifies these assets.
Raw experiment data, prototypes and working plans stay on the experiment branches named at the start of each measurement summary.
The consolidated evidence index is [measurements/README.md](measurements/README.md).
The runtime promotion decision is [ADR 0010](adr/0010-thin-self-contained-learned-tier-runtime.md).
