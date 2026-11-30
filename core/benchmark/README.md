# Rule benchmark data

- `vague-prompts.txt` is the 168-prompt library from [akg268/prompt-preflight](https://github.com/akg268/prompt-preflight/blob/aecb4b839c4c98d0fc868881ac314c4397341152/src/prompt_preflight/data/vague_prompts.txt), included under the [MIT license](LICENSE.prompt-preflight).
- `good-prompts.jsonl` contains 168 unchanged issue descriptions from the [SWE-bench Lite test split](https://huggingface.co/datasets/princeton-nlp/SWE-bench_Lite/tree/6ec7bb89b9342f664a54a6e0a6ea6501d3437cc2). Each record retains its SWE-bench instance ID. We use the benchmark's curated, actionable issue descriptions as a proxy for well-specified coding prompts. The sample excludes security- and credential-related text and selects the lowest SHA-256 hashes of `preflight-swe-lite-v1:<instance_id>` among remaining rows. See the [SWE-bench project license](LICENSE.swe-bench).

`npm run benchmark` runs the development split. Keep the complementary split for final checks with `npm run benchmark -- --holdout`. The script assigns each prompt to the holdout when the first byte of SHA-256 of `preflight-rule-benchmark-v1:<prompt>` is below 64. Neither sampling nor split assignment uses rule results.

The overall flag is the hook's `analyze(prompt).shouldClarify`. Per-rule rows count prompts with that finding once, including informational findings, so rows can overlap. No workspace lookup is supplied, so the benchmark does not exercise the missing-file rule. The two source collections differ in length and style. These rates describe the fixture data and the hook's clarification decision.
