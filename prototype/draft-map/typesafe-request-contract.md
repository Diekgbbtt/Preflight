# TypeSafe request contract draft (throwaway prototype)

Status: design draft, 2026-12-23. No live request has been sent.

## Scope

This contract replaces the failed embedding labeller in `prototype/draft-map` with one `POST /v1/systemone` request per draft map run.

It removes:

- the local `@huggingface/transformers` dependency;
- greedy leaf bootstrap and in-memory leaf vectors;
- lazy part embedding and the part cache;
- detail-prototype discrimination.

It keeps:

- the deterministic draft-map seam and symbolic top scoring;
- the minimum-word-delta plus fixed-delay trigger;
- the deterministic suppression rule for conditional leaves;
- the existing evaluation gate and held-out calibration requirement.

It does not preserve part-level detail assignment or evidence spans. Leaf presence is judged over the whole draft.

## TypeSafe orientation

Read on 2026-12-23 from:

- `https://docs.typesafe.ai/api/system-one.md`
- `https://docs.typesafe.ai/primitives.md`
- `https://docs.typesafe.ai/primitives/noul.md`
- `https://docs.typesafe.ai/primitives/score.md`
- `https://docs.typesafe.ai/primitives/advanced.md`
- `https://docs.typesafe.ai/concepts/state.md`
- `https://docs.typesafe.ai/concepts/how-to-build-with-system-one.md`
- `https://docs.typesafe.ai/models.md`
- `https://docs.typesafe.ai/confidence.md`
- `https://docs.typesafe.ai/model-jaggedness.md`
- `https://docs.typesafe.ai/sdk/javascript.md`

Relevant facts:

- Endpoint: `POST https://api.typesafe.ai/v1/systemone`.
- Authentication: `Authorization: Bearer <API_KEY>`.
- Request fields: `model`, `state`, `questions`.
- Question types: `noul`, `choice`, `score`, `box`. There is no caller-supplied arbitrary response schema.
- A `noul` returns one number, 0 to 1: the probability that the answer is yes. It has no separate `confidence` field and no evidence text.
- `choice` and `score` return probabilities and a derived `confidence`; they do not return free-form evidence either.
- Every question in a request sees the same `state` and is answered independently. One question's answer cannot condition another question in the same request.
- Question count has no fixed limit. Limits are per-request context (64k tokens by default) and per-question context (32k tokens by default). Long-context opt-in raises both to 262k.
- The current LTSafe model is `jev-1.16.0`. The docs show `jev-latest` pointing at `jev-1.14.0`, so the experiment must pin `jev-1.16.0`.
- Published price is $0.042 per million input tokens ($0.021 promotional rate through 2026-12-31 UTC); output tokens are free.
- Jev is a System One decision model, not a text generator. It does not produce spans, rationales, or arbitrary JSON.

## Critical assessment

### Verdict

The simplification is directionally right. It removes the measured failure point: a weak detail discriminator and leaf cosine matcher that capped gold leaf recall at 66.28% before leaf matching even helped.

The quality gain is not automatic. The single request is forty independent binary decisions, not one hierarchical classification. Its ceiling depends on leaf boundaries, calibration, and keeping irrelevant rubric text out of each judgment.

### What gets simpler

| Area | Before | After |
|---|---|---|
| Runtime dependency | `@huggingface/transformers` plus ONNX runtime binaries, about 508 MB installed | No local encoder; one HTTPS endpoint |
| Bootstrap | 80 leaf prototype vectors plus 7 detail prototypes, about 122 KB | No vectors |
| Draft analysis | Split, embed each part, classify detail, search leaves | One request with 40 Noul questions |
| Memory lifecycle | Vector maps and part cache cleared on dispose | Request state and answers only |
| Detail assignment | Separate failure point that hid 29 of 86 gold leaves | Detail is derived from the leaf catalog; no detail gate |

### What gets more complex

- Network dependency: timeout, retries, rate limits, availability, and error handling.
- Credential handling: the key must stay server-side or in a local prototype; it must not ship in the extension bundle.
- Data egress and privacy review: draft text and any code excerpts in the draft leave the machine.
- Request contract maintenance: 40 question definitions and leaf boundaries must stay synchronized with `core/src/rubric.ts`.
- Calibration: 40 probabilities need thresholds; the old cosine threshold does not transfer.
- Provider state: model version, pricing, and API schema are external.
- Test harness: deterministic mocked evaluation becomes a live provider integration unless responses are recorded.

### Risks and defects that can reduce quality

1. **Flattening removes hierarchy.** Forty Nouls are independent. They cannot enforce that a detail is relevant before judging its leaves, and they cannot resolve conflicts between nearby leaves. False positives in `nonFunctional` and `consequents` can return.
2. **Leaf boundaries overlap.** Labels such as `Affected area` versus `Surface`, `Capability` versus `Input-output contract`, and `Contextual invariant` versus `Negative requirement or non-goal` need contrastive `true` and `false` criteria. Without them, probabilities will co-fire or trade off.
3. **A shared state with all 40 leaves would add distractors.** Jev's docs warn that irrelevant detail in state lowers accuracy. Each question should carry its own leaf specification, not all 40 leaf specifications in `state`.
4. **Noul is not an evidence score in the rich sense.** It is the probability that a proposition is true. It does not give a span, a rationale, or a separate confidence. If the UI or ranking needs spans, this contract loses that output.
5. **Part-level labels are not preserved.** Asking 40 leaves for every part multiplies questions: a 17-part draft would need 680 Nouls and exceed the 64k per-request limit once definitions are included. One call can support leaf presence over the whole draft, not per-part classification.
6. **Calibration is unproven.** The eight seeded study-kit drafts have 86 gold leaves, and no gold leaves in `nonFunctional` or `consequents`. Tuning 40 thresholds on that set would overfit. A separated calibration set and a held-out gate set are required.
7. **Conditional suppression must stay in code.** The model should still answer presence for all 40 leaves, including conditional leaves. Code then excludes conditional leaves from `missing` rankings. Encoding suppression as negative phrasing in a question risks literal misreading and loses the distinction between stated and missing.
8. **Operational failures can look like absence.** A timeout, 429, or malformed response must return an error or skip the map. It must never become "all leaves absent".
9. **Model drift and aliases.** `jev-latest` currently points to `jev-1.14.0`, not `jev-1.16.0`. Pin the version and log the response `model`.
10. **Latency and trigger interaction.** A remote call adds latency to the 800 ms trigger path. In-flight edits still need stale-run discard; retries must not publish an older run.
11. **Key location and name mismatch.** The key was found in `/Users/diekgbbtt/Preflight/.env` under `API_KEY_TYPESAFE`, not in this worktree. The TypeSafe JS SDK default environment variable is `TYPESAFE_API_KEY`, so a direct HTTP prototype or explicit mapping is needed.

### Quality risks by decision

- **One request replaces detail discrimination, embedding and leaf classification:** valid as a draft-map stage, but not valid as a hierarchical classifier. Detail presence becomes a derived sum of leaf probabilities.
- **All leaves articulated thoroughly:** required, but belong in each leaf's own question criteria, not in shared state.
- **Evidence score per leaf:** interpret this as the Noul probability that the leaf is stated. Do not add a second Score question per leaf unless graded evidence is separately justified.
- **Existing conditional suppression:** apply after the response in deterministic code. Do not ask the model to suppress missing conditional leaves.
- **One decision LLM call:** Jev is not a generative LLM. The single call is one System One request with 40 typed Noul questions.

## Request contract

### Transport

```
POST https://api.typesafe.ai/v1/systemone
Authorization: Bearer $API_KEY_TYPESAFE
Content-Type: application/json
```

Model: `jev-1.16.0`.

### State

Keep only content shared by all questions. Do not send the full leaf catalog in `state`.

```json
{
  "draft": {
    "rubricVersion": "v3",
    "text": "Fix the product search on the Bean & Leaf shop page."
  }
}
```

### Questions

Send exactly 40 Noul questions, one per leaf in `prototype/draft-map/rubric-snapshot.json`:

- 37 detail leaves across `systemContext`, `taskContext`, `functional`, `nonFunctional`, `target`, `consequents`;
- 3 proof leaves under `successCriterions`.

Question key format: `leaf__<detail>__<snake_case_label>`. The key is local to code and is not shown to the model.

Each question has:

- `type`: `"noul"`;
- `instructions`: a structured object with the direct question, `inspect` path, and the single leaf record;
- `criteria.true`: what counts as stated, including permitted concrete examples, requirements, or prohibitions;
- `criteria.false`: what does not count, with `not_for` naming the nearest confusing leaf or condition.

Example question for one leaf:

```json
{
  "leaf__systemContext__affected_area": {
    "type": "noul",
    "instructions": {
      "question": "Does `draft.text` state the leaf attribute described in `leaf`?",
      "inspect": "`draft.text`",
      "leaf": {
        "id": "systemContext.affected_area",
        "detail": "systemContext",
        "detailGloss": "the system around the task",
        "label": "Affected area",
        "definition": "The draft names the product area, view, or feature that the change touches."
      }
    },
    "criteria": {
      "true": {
        "what": "The draft names the product area, view, or feature that the change touches, even briefly.",
        "examples": [
          "the account settings form",
          "the Bean & Leaf product search page"
        ]
      },
      "false": {
        "what": "The draft names no product area, view, or feature that the change touches.",
        "not_for": "Naming only a file path, a function, or a generic wish with no product area.",
        "examples": [
          "Fix the bug.",
          "Make it faster."
        ]
      }
    }
  }
}
```

A second leaf with a boundary that commonly co-fires:

```json
{
  "leaf__functional__capability": {
    "type": "noul",
    "instructions": {
      "question": "Does `draft.text` state the leaf attribute described in `leaf`?",
      "inspect": "`draft.text`",
      "leaf": {
        "id": "functional.capability",
        "detail": "functional",
        "detailGloss": "what must become true",
        "label": "Capability",
        "definition": "The draft states what the change lets the user or the system do."
      }
    },
    "criteria": {
      "true": {
        "what": "The draft states a behaviour the user or system can then perform or observe.",
        "examples": [
          "search product names and SKUs",
          "show an inline Saved message beside the Save button"
        ]
      },
      "false": {
        "what": "The draft names only a feature area, a file, or a wish without stating what the change lets the user or system do.",
        "not_for": "A field contract, a test, or a quality attribute.",
        "examples": [
          "Fix the product search.",
          "Improve the settings form."
        ]
      }
    }
  }
}
```

The full request has the form:

```json
{
  "model": "jev-1.16.0",
  "state": {
    "draft": {
      "rubricVersion": "v3",
      "text": "<full draft text>"
    }
  },
  "questions": {
    "leaf__systemContext__affected_area": { "...": "as above" },
    "leaf__taskContext__...": { "...": "40 entries total" }
  }
}
```

### Leaf specification source

Generate each `instructions.leaf` record from `prototype/draft-map/rubric-snapshot.json`:

- `id`: `<detail>.<snake_case_label>`;
- `detail`;
- `detailGloss`: the detail's gloss from the rubric;
- `label`;
- `definition`;
- `synonyms`: include only when the leaf has them.

Generate `criteria.true` and `criteria.false` from the leaf definition plus hand-checked boundary examples. Do not copy the same generic examples into every leaf.

### Response contract

```json
{
  "model": "jev-1.16.0",
  "answers": {
    "leaf__systemContext__affected_area": {
      "type": "noul",
      "noul": 0.94
    },
    "leaf__functional__capability": {
      "type": "noul",
      "noul": 0.82
    }
  },
  "usage": {
    "input_tokens": 0,
    "output_tokens": 0
  }
}
```

All 40 answer keys must be present with `type: "noul"` and a number in [0, 1]. Any missing answer, non-noul answer, HTTP error, network error, or timeout fails the run.

### Client reduction

After a valid response, code deterministically computes the same map shape used by the symbolic scorer:

1. Record `statedProbability[leafId] = answer.noul`.
2. Mark a leaf present when `statedProbability[leafId] >= threshold[leafId]`.
   Use one documented starting threshold, not a tuned per-leaf table on the eight fixtures.
3. Populate `labels[detail]` with present leaves in that detail. Detail presence is derived; there is no separate detail question.
4. Compute `countLeaves`, `deriveTops`, `weightedTotal`, and `rankMissingLeaves` unchanged.
5. Exclude conditional leaves from missing rankings, as `rankMissingLeaves` already does. Conditional leaves may still be present and count when they pass their threshold.
6. Record provider metadata: response `model`, usage, latency, threshold version, rubric version.
7. On any failed call, publish no map and do not deliver a stale map as fresh.

### What this contract does not provide

- Part-level labels or spans.
- A rationale or evidence quote.
- A graded evidence strength separate from presence probability.
- A separate confidence field for each Noul.
- Live model calls beyond the single TypeSafe decision request per draft map run.

## Recorded decisions (2026-12-23)

The owner approved the following scope before implementation:

1. **Live calls approved.** The prototype sends only existing evaluation fixture draft texts to TypeSafe. The key is read from `/Users/diekgbbtt/Preflight/.env` under `API_KEY_TYPESAFE` via an explicit env-file path. The prototype never prints or copies the key.
2. **Forty leaf Nouls only.** The request sends 40 leaf-stated questions. It does not add detail-applicability questions. Detail presence is derived from passing leaves.
3. **Whole-draft leaf scores.** The prototype keeps every leaf probability and label. It drops part-level spans and adds no localization call.
4. **Starting threshold 0.7.** One threshold applies to all leaves, following the TypeSafe Noul starting point. The prototype does not tune it on the gate fixtures. Calibration examples report descriptive results only.
5. **Direct HTTP provider, zero runtime dependencies.** The prototype uses built-in `fetch` and pins `jev-1.16.0`. It validates all 40 answers, the response model, and the probability range. Any failure throws and publishes no map.
6. **No local cache or vector store.** Each `analyzeDraft` call sends one TypeSafe request. The engine retains no draft text or vectors after returning the map. The evaluation records provider metadata and raw evaluation results.

## Live probe plan

Before running the full evaluation, send one request for one seeded draft and check:

- accepted model ID and response shape;
- input token count and estimated cost;
- latency;
- whether all 40 Noul answers are present;
- whether the draft text alone stays within context limits.

The probe sends the selected seeded study-kit draft text to TypeSafe.

## Calibration iteration amendment (2026-12-23)

The first live MVP run failed the quick score gate on over-labelling (`docs/measurements/draft-map-typesafe-2026-12-23/results.md`).
The owner approved a calibration iteration on the pinned learned-tier calibration subset and the existing gate only (`prototype/draft-map/typesafe-calibration-plan.md`).

The experimental contract adds a 47-question variant beside the unchanged 40-question contract:

- 40 leaf Nouls as defined above plus 7 applicability Nouls, one per bucket: `systemContext`, `taskContext`, `functional`, `nonFunctional`, `target`, `consequents`, `successCriterions`.
- Each applicability Noul asks whether the draft's change requires that detail bucket; code gates bucket leaves by a calibrated applicability threshold.
- All 47 answers are validated with the same model, type and probability-range checks as the 40 leaf answers.
- The 40-question contract remains the default and keeps its previous question set hash.

The calibration iteration is throwaway and does not adopt either variant in production.
