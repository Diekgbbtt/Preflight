# The audited realistic corpus clears the full prototype gate and adoption guard

Status: accepted (2026-12-23, measurement learned-tier-realistic-2026-12-23); production activation superseded by ADR 0008 and ADR 0010 (2026-12-28)

Status note (2026-12-28): The decision text below is historical.
ADR 0008 and ADR 0010 supersede its production activation decision.
Prototype paths named below live on the experiment branches named in the measurement summaries.

ADR 0006 left the learned heads inactive because the first realistic-corpus attempt resolved 0 percent of frozen evaluation drafts without fallback, held-out pure leaf micro F1 was 75.41 percent and the corpus had no consent or independent audit record.
This delivery rebuilt the corpus as repository-authored realistic feature-brief prose, added consent and provenance validation, a strict leakage guard and an independent blind audit, and retrained the 49 shallow heads with recall-leaning per-leaf thresholds and draft-level confidence calibration.
The prototype gate now passes all original and stricter rule-tier checks, the adoption guard passes at 21.74 percent non-fallback share, and corpus integrity checks pass.
The learned heads are still not wired into `core`, the extension or the hook in this delivery.

## Decisions worked out

1. **Corpus and consent basis:** the corpus has 10,072 rows over 31 domains, split 6,824 train (21 domains), 1,625 calibration (5 domains) and 1,623 test (5 domains).
   Rows are repository-authored synthetic text with no personal data and carry a `synthetic-owned` consent record under `consent-v1`.
   No real user prompt, study log, recorded answer, workspace file or QUICK_SYSTEM example was collected or used.
   Real-data ingestion requires a validated per-subject consent record with hashed subject id, allowed `model-training` use, de-identification and revocation, and fails closed without it.
   This is not a substitute for consented real user data; future real corpora still need opt-in, local de-identification, secret removal and human audit.
2. **Leakage guard:** the generator now removes rows that match or nearly match frozen evaluation drafts, cascade cases, QUICK examples, enhanced prompts or deep questions at 0.7 Jaccard token similarity, and treats punctuation-normalized exact matches as leakage.
   Three near matches were removed; the frozen corpus has zero exact and zero near matches.
3. **Independent audit:** a deterministic blind sample of 121 rows (61 train, 30 calibration, 30 test) covered all 40 leaves.
   A fresh independent reviewer agent saw only row ids, split and text plus the label guide, never templates, labels or provenance.
   A pilot round exposed guide ambiguity and reached 39.67 percent exact set agreement; after explicit label conventions, a fresh blind round reached 93.39 percent exact set agreement, 97.31 percent micro F1 and 98.25 percent macro F1, with 8 boundary-choice disagreements.
   The audit is an independent blind agent review, not a human expert audit.
4. **Training and calibration:** L2 selection uses calibration leaf macro F1 over `[0.0001, 0.0002, 0.0005]`; 0.0001 won for pure and hybrid.
   Per-leaf thresholds optimize F-beta 2 on calibration leaf decisions to favor recall; the calibrated fallback guards false confidence.
   Fallback mode and threshold are selected on 485 calibration draft units mixing 200 singleton and 285 multi-part units, not on single parts.
   Min-fired confidence at threshold 0.65 was selected on calibration, and an empty part prediction always falls back.
5. **Embedding consistency:** the encoder now embeds one text per model call.
   Batched MiniLM calls padded shorter rows and changed their vectors in the quantized runtime; single-text calls keep training, calibration and inference identical.
6. **Guard and activation outcome:** pure held-out leaf micro F1 is 83.43 percent (hybrid 86.81 percent) with zero zero-F1 leaves.
   Non-fallback share is 21.74 percent (4 cascade cases and 1 study draft), and all five non-fallback predictions are exact on their three tops.
   The original gate passes 6 of 6, the stricter rule-tier gate passes 6 of 6 with corrected weighted-score MAE 3.73 equal to the rule tier, and corpus integrity passes.
   The gate reports `productionReady: true` for the prototype.
7. **Production boundary remains closed in this delivery:** the non-fallback share is narrow and every resolved unit is a single-sentence vague draft; every multi-part evaluation draft still falls back to the deterministic rule tier.
   The deep-review and rewrite consumers remain deterministic mocks, the runtime footprint remains 508 MB of dependencies plus 23.7 MB of model cache, and no Phase 5 packaging or feature flag was added.
   Production integration may start with Phase 5 hardening, but the deterministic rule tier remains the shipped path until packaging, rollout and real consumer checks complete.
8. **Trigger negation stays separate:** stale deliveries remain zero, and the one-word negation edit still becomes stale without scheduling a run.

## Consequences

- `prototype/learned-tier/` now contains the realistic corpus, consent and leakage helpers, audit tooling, audit artifacts, retrained model artifact and raw results.
- `prototype/learned-tier/README.md` describes the new commands and results.
- `docs/measurements/learned-tier-realistic-2026-12-23/results.md` records full metrics, segment analysis, audit outcomes, learnings and limitations.
- The previous measurement `docs/measurements/learned-tier-2026-12-23/results.md` and ADR 0006 remain the historical baseline for the first synthetic corpus.
- The next work is Phase 5 packaging and rollout hardening, a real deep-review or rewrite consumer trace, review of the eight audit boundary disagreements, and a consented human-audited real prompt corpus before general rollout.

Follow-up: ADR 0008 and the fallback-boundary stress report `docs/measurements/learned-tier-boundary-stress-2026-12-23/results.md` show zero incremental quality benefit on frozen evaluation fixtures and reject production activation.
The corpus and mechanical gate results in this record remain historical evidence.
