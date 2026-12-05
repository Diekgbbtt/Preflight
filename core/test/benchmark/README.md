# Rules benchmark data

Used by `npm run benchmark` (#3). It measures how often the local rules ask for clarification (`analyze().shouldClarify`, the hook's decision): on vague prompts we want them to, on good prompts we don't.

| File | Prompts | Source | License |
|---|---:|---|---|
| `vague.jsonl` | 214 | [akg268/prompt-preflight](https://github.com/akg268/prompt-preflight) `src/prompt_preflight/data/vague_prompts.txt`, comments and duplicates removed, order kept | MIT, © 2026 Prompt Preflight contributors |
| `good.jsonl` | 250 | Problem statements from [SWE-bench Verified](https://huggingface.co/datasets/princeton-nlp/SWE-bench_Verified) (test split), ids are `instance_id` | SWE-bench: MIT. The texts are GitHub issues from the listed open-source projects |

**Why SWE-bench Verified.** Annotators kept these issues because they are specified well enough to solve, so "good" is a label we did not write ourselves. Selection: statements of 80 to 1,499 characters after trimming (307 of 500), sorted by SHA-256 of `instance_id`, first 250 kept.

**Limits.** The good prompts are bug reports, not instructions written for an agent. Many describe the problem and leave the change implied. Code blocks and REPL output are common. Prompts from our own Claude Code history or from classmates would be closer to real use. Add them to `good.jsonl` with a new id prefix.

**Held-out part.** About 30% of each set is held out, chosen by a hash of the id (`splitOf` in `rulesBenchmark.ts`), so adding prompts never moves existing ones. Tune rules on the dev numbers only. `npm run benchmark` prints per-rule counts for the dev split; `--held-out-rules` shows them for the held-out split.
