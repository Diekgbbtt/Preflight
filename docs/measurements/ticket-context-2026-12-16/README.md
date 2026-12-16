# Ticket-aware deep review: decision note (#123, Phase A)

**Decision:** the candidate prompt meets three of the four criteria fixed in #123 but misses precision (66.4% < 75%). Phase B (the product change) does not start yet. One more prompt iteration targets the generic findings the candidate still raises when a ticket is present, and is rerun on the same drafts against the same criteria.

## Question

In the user study, 17 of 35 deep review questions missed the ticket's open requirements. Preflight never saw the ticket, so it asked about what participants wrote, including things the ticket excluded (8 of 17). Does giving the deep review the ticket fix this?

## Setup

- **Cells (2 × 2):** prompt `deep-v4` or the candidate (`deep-v5`, script only) × ticket absent or present. With `deep-v4`, the ticket is an @-mentioned file. With the candidate, it is a `<ticket>` block with rules: left-out requirements become issues, excluded items are flagged as out of scope.
- **Model:** Sonnet, medium effort, 3 runs per draft and cell.
- **Drafts with a ticket (40):** the 20 drafts participants sent to deep review and 5 baseline first messages (Tasks A and B), plus 15 synthetic drafts, 3 per ticket (one leaving out two seeded details, one complete, one asking for the excluded item). Tickets: the study's WEB-482 and WEB-517, and three GitHub issues: [t3code#5](https://github.com/chrislaughlin/t3code/issues/5), [pi-extensions#99](https://github.com/lwlee2608/pi-extensions/issues/99), [MasterDeck-Terminal#170](https://github.com/amntoppo/MasterDeck-Terminal/issues/170).
- **Drafts without a ticket (11):** scored with the existing deep edge-case checks.
- **Scored details:** 4 per ticket (A1–A4, B1–B4 and so on). Decoys and kept-as-is details are not scored.
- **Labels:** three isolated raters (Opus twice, Sonnet once) labelled every question and issue without seeing the cell; majority label. All three agreed on 80% of findings. 36 rows (6 without a majority, 30 spot checks) were settled by Codex, a fourth LLM, not a human; it agreed with the majority on 26 of the 30 spot checks.
- **Replay check:** the replayed `deep-v4` study reviews reach 50.9% question precision; the study measured 51% (18 of 35).

## Results

All 40 drafts with a ticket, 120 reviews per cell:

| Cell | Precision | Recall of left-out details | Questions about excluded items | Excluded items flagged |
|---|---|---|---|---|
| `deep-v4` | 42.0% | 17.3% | 31 | 3 |
| `deep-v4` + ticket file | 57.0% | 35.3% | 25 | 39 |
| Candidate | 40.8% | 18.4% | 35 | 8 |
| **Candidate + ticket** | **66.4%** | **56.9%** | **0** | **58** |

Precision is the share of findings that ask for or refine a scored detail. Recall counts only the details a draft leaves out.

| Criterion (fixed in #123) | Result |
|---|---|
| Questions about excluded items down ≥ 75% | ✅ 31 → 0 |
| Recall not lower | ✅ 17.3% → 56.9% (study drafts only: 18.0% → 53.9%) |
| No regression without a ticket | ✅ 65 of 69 edge-case checks, vs 63 |
| Precision ≥ 75% | ❌ 66.4% (questions only: 68.9%) |

What else:
- Giving `deep-v4` the ticket as a plain file already helps recall, but it still asks about excluded items (25). The rules in the candidate are what remove them.
- Per ticket, precision is 74.4% on WEB-482 and 62.5% on WEB-517. The three GitHub tickets have only 9 reviews per cell each, too few to read separately.

## Why precision misses

The candidate's 387 findings with a ticket:

| Category | Share |
|---|---|
| Asks for a left-out detail | 44% |
| Refines a stated detail | 22% |
| Flags an excluded item as out of scope | 15% |
| A legitimate open point the ticket leaves open | 5% |
| Anything else | 14% (53) |

The 53 "anything else" findings are mostly the generic checks of `deep-v4`, which the ticket often already answers (keyword grouping, approximate):
- no done check or tests named: 23;
- change the code or only review it, or which part of the ticket to do: 15;
- which file or component: 10;
- other: 5.

Flags of excluded items are what the candidate's rules ask for, but #123 does not count them as hits. Counting them would give 81.4%. That is a change made after seeing the data, so it is reported here and not used for the decision.

## Next step

A second candidate: when a ticket is present, the generic checks treat the ticket as the answer (its acceptance criteria as the done check, its scope as the task) and only raise them when the ticket leaves them open too. Rerun the two candidate cells on the same 51 drafts, with the same raters and the same four criteria, including precision ≥ 75%. If it passes, Phase B (task source per task, `deep-v5`) gets its own issue.

## Limitations

- Settling was done by an LLM, not a human.
- The synthetic drafts were written by an LLM; their left-out details were seeded.
- Raters could sometimes tell the cell, because candidate findings say "the ticket says…".
- One review model (Sonnet). The participant drafts stay local; only aggregates are published here.

Cost: $6.02 for reviews, $1.11 for the synthetic drafts, $13.76 for raters.
