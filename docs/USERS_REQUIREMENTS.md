# User requirements from the interviews

Scope: problems reported by eight computer-science students about agent-assisted software development.
The solution assessed here is Prompt Preflight, a pre-send prompt checker for coding agents.
The Claude Code hook is a legacy MVP and is excluded from this assessment.
The solution assumes that the user has a clear intent and goal.
It does not invent unknown implementation details, discover the goal, help the user acquire missing knowledge or validate external identifiers.
The study targets simple development tasks.
Clarification for long or expensive runs is out of scope.
The notes use the identifiers P0-P5, P7 and P8; P6 is not represented in the source notes.
Quotes marked "translated" were translated from the interview language.

## Problem themes

The table merges the sixteen original theme notes into seven distinct problems.
Four original notes are not merged: clarifying questions, identifier precision, model limitations and accuracy.
The scope notes and the gaps section give the reason for each.
The merge map after the table records which original notes each row absorbs.

| Theme | Participants | Description | Raw quote |
|---|---|---|---|
| **Underspecified goal, outcome and scope** | P0, P1, P4, P5, P7, P8 | Drafts omit the intended outcome, the success check, or the boundary of the change, so the agent fills the gap with assumptions that miss the intended result. P0 front-loads the project overview and feature interactions; P4's guide demands a task and a success check; P7's revised request spelled out the goal and scope. P1 adds that a user may not know the solution or architecture well enough to specify it precisely, which can send the agent down the wrong path. P5's "read the documents" is the limiting case: it states an action but no result. | “The first prompt, it's going to be the most important one, just to lay out the whole project.” (P0)<br>“It just took assumptions on how things should be and these assumptions then didn’t match.” (P8, 12:12) |
| **Lost, implicit or generic context** | P0, P1, P3, P7, P8 | Long chats lose earlier context: the model's reviews cover only recent work, and short follow-ups point at earlier messages instead of restating them. P3's fix is a fresh chat with a handoff prompt. P7 welcomed a built-in context aid; P8 relies on repository instructions and wants context carried across sessions without repeating it. P0 and P1 want advice grounded in the user's specific situation, including chat history and private data, not generic advice. | “The review was very often only about that bug.” (P3, translated)<br>“I don’t need to include this into every prompt.” (P8, 8:41)<br>“Backed by a smart LLM with private access to the relevant context.” (P0/P1) |
| **Task-specific scope and prompt structure** | P0, P1, P3, P4 | One prompt should carry one bounded task, with explicit files, boundaries, tests and acceptance evidence. P4 splits work into small chunks and checks each; P3 separates context gathering from instruction. P0 and P1 show two valid structures: a broad or uncertain request elicits context, while bounded engineering work states scope, constraints, tests and acceptance evidence. P1's task says "implement only the first step of the design v2." | “implement only the first step of the design v2.” (P1) |
| **Integration and non-intrusiveness** | P0, P1, P2, P3, P5, P7, P8 | The aid must fit the existing workflow. P5 requires it inside the chat while typing; P2 requires it to be lightweight and not slow the workflow; P1 warns that a visual highlight can distract during deep thinking; P0 wants a non-intrusive visual highlight. P3 and P7 would use it for larger tasks but not quick work. P8 wants feedback detailed enough to show what the model must infer. | “In a non-intrusive visual highlighting way...” (P0)<br>“How clear is your instruction already?” (P8, 24:04) |
| **Incremental work, human checkpoints and rework cost** | P0, P1, P7, P8 | Long autonomous runs accumulate opaque decisions. P0 reviews work at phase boundaries; P1 prefers microtasks and staying in the loop. Rework and plan limits make each token-heavy iteration expensive: P7 becomes more careful near a personal plan limit, and P8 loses time to iterations and values a cheap check before a costly run. | “I always try to be inside loop.” (P1)<br>“I will be much more careful about prompting.” (P7, 7:47) |
| **Independent verification** | P0, P1 | Agent-generated tests can overfit the implementation and miss ordinary failure cases. P0 warns that tests "will pass" while overlooking cases where the code breaks; P1 uses an independent assessment agent and manual checks to reduce review bias. A prompt that asks for tests is not the same as an independent verification of the result. | “It will create tests that pass” while overlooking cases where the code breaks. (P0) |
| **Human comprehension and educational guidance** | P0, P1, P2 | The volume of generated code can exceed what a person can understand and monitor. P1 identifies this mismatch. P0 treats orchestration and validation as prerequisites for confidence in more autonomous work. P2 wants "good versus bad" practice tips so prompt-engineering skill improves over time. | “How much these agents can produce and how much a human can be able to monitor.” (P1)<br>“Tell me what isn't good information in my prompt and what I should change...” (P2) |

### Merge map

- **Underspecified goal, outcome and scope** merges "Vague goals" (P4, P5), "Specification of intent and context" (P0, P1), and "Vague goals and scope" (P7, P8).
- **Lost, implicit or generic context** merges "Lost or implicit context" (P3), "Contextual awareness" (P0, P1), and "Lost or implicit context" (P7, P8).
- **Task-specific scope and prompt structure** merges "Scope per prompt" (P3, P4) and "Task-specific prompt structure" (P0, P1).
- **Integration and non-intrusiveness** merges "Integration & UX" (P3, P5), "UI/UX & Intrusiveness" (P0, P1, P2), and "Integration & UX" (P7, P8).
- **Incremental work, human checkpoints and rework cost** merges "Incremental work and human checkpoints" (P0, P1) and "Rework and usage limits" (P7, P8).
- **Independent verification** keeps "Independent verification" (P0, P1).
- **Human comprehension and educational guidance** merges "Human comprehension and supervision" (P0, P1) and "Educational Guidance" (P2).

### Synthesis

The strongest shared pattern is not simply "write longer prompts": prompt structure must fit the task.
Broad or uncertain work benefits from eliciting context; bounded engineering work benefits from explicit scope, constraints, tests and acceptance evidence.
Both require checkpoints and independent verification.
The merged set therefore contains two different classes of problem.
The first class is prompt specification: goal, context and scope.
The second class is agent workflow: checkpoints, independent verification and human supervision.
Integration and educational guidance cut across both classes.
A pre-send prompt checker can address the first class directly and can only mitigate parts of the second.

## Traceability assessment

### How to read the matrix

"Ablation" means the feature removes the cause of the problem, not just detects it.
The status values are **Complete**, **Partial**, **None** and **Out of scope**.
"Ergonomics" means the cost and friction of using the feature in the normal workflow.
The solution assessed is the VS Code panel (local rule checks, local learned-tier quick score, deep review, improved prompt and send gate) with the Claude Code and Codex providers. The Claude Code hook is a legacy MVP and is not assessed.
The assessment uses the current contracts in `README.md`, `CONTEXT.md`, `docs/ARCHITECTURE.md`, `docs/LLD.md`, `docs/DESIGN.md` and `docs/USAGE.md`.
Where behaviour and documentation differ, the matrix follows the code.

| Theme | Feature contract(s) | Ablation | Ergonomics |
|---|---|---|---|
| **Underspecified goal, outcome and scope** | Local rule checks: vague verbs, ambiguous nouns, missing success criteria, up to three questions. Quick score: layered rubric with 3 tops, 6 details and 40 leaf attributes, weighted 25/50/25. Deep review prompt: ranked missing-leaf attributes, qualitative sufficiency, sequential questions up to three with options, assumptions, `ready`. Improved prompt: Context/Change/Success criterions, recorded answers and project facts, unknown details omitted, no placeholders. Send gate: optional confirmation. | **Partial.** The tool checks whether the stated goal, outcome and scope are clear and gives a path to fill gaps in the prompt. Goal discovery is out of scope: the user is assumed to have a clear intent and goal. The rewrite omits unknown details, and "Use this prompt" does not trigger a fresh review. | **Mixed.** The panel is optional and non-blocking, and deep review is explicit. The fixed three-section rewrite is easy to scan but may not fit exploratory work. |
| **Lost, implicit or generic context** | Panel deep review: bounded context from @ files, git diff, diagnostics, session slice, instruction files, earlier Q&A, a fresh quick score and ranked missing-leaf attributes; the manifest shows used, cut and omitted sources; consent gates code. Tasks persist draft, Q&A, reviews and rewrites; Claude terminal reuse keeps follow-ups in one conversation. | **Partial.** The panel can carry explicit files, prior session state and repository instructions, which directly reduces generic advice and repeated context. It does not automatically read the current chat in Claude Code, and the default `prompt-files` mode plus consent-off means code may be absent. | **Mixed.** @ references and consent add steps; workspace mode trades privacy for convenience. The context manifest is transparent, but the task model and the reload-to-placeholder behaviour add friction. |
| **Task-specific scope and prompt structure** | Local rules: broad-scope and multi-task findings, bounded cues, one-task question. Quick score: layered rubric with changeReq weighted 50%. Deep review: ranked missing-leaf attributes, qualitative sufficiency, questions for disconnected decisions; irrelevant details are skipped. Improved prompt: Context/Change/Success criterions and explicit constraints; an already-clear draft stays unchanged. | **Partial.** The tool nudges toward one bounded task and explicit acceptance evidence. It does not choose a structure by task type, split a large task into steps, or enforce phase checkpoints. The rubric is one generic structure for both P0's exploratory roadmap and P1's tight engineering contract. | **Mixed.** The score, the categories and the sections are easy to scan, and the clear-draft bypass avoids needless rewriting. The fixed template can feel prescriptive for exploratory work, and local scope rules can fire on words such as "all" or "project". |
| **Integration and non-intrusiveness** | Panel: activity-bar view, shortcut, local rule checks on input, local quick score after a 1,200 ms debounce, no model calls while typing, explicit deep review, task catalog, optional send gate. Providers: Claude Code and Codex; terminal or clipboard handoff. | **Partial.** The panel is non-intrusive and fast for local checks, but it is a separate surface, not inside the chat while typing. It does not meet P5's "inside the chat while typing" requirement. | **Mixed.** The panel respects P1's distraction concern and P2's lightweight requirement for local rules. The extension has no skip or trivial mode, so P3's and P7's quick-task exception is not honoured. P8's detail requirement is met by deep review questions and assumptions. |
| **Incremental work, human checkpoints and rework cost** | Free local rules; explicit deep review and rewrite; optional send gate; task history; Claude terminal reuse and follow-ups. No checkpoint orchestration, no automatic task splitting, no pre-call cost estimate or budget cap; CLI usage is reported after the call. | **Partial.** The free local check is the cheap pre-run check P8 asks for, and explicit model calls give some cost control. The tool does not implement human checkpoints, phase boundaries or microtask decomposition, and it does not cap or forecast model spend. It may add one deep review and one rewrite call. | **Mixed.** Local rules cost nothing; deep review is opt-in. But the user must know to request it, the send gate is off by default, and cost feedback arrives after the call. A user near a plan limit has no before/after cost estimate. |
| **Independent verification** | Local rules and deep review ask for success criteria and tests; the improved prompt writes a Success criterions section. No independent agent, test execution, or comparison of agent output with the prompt. Session slices and diagnostics can show prior test results, but they are context, not independent verification. | **None (out of scope).** Preflight improves the prompt's acceptance criteria; it does not verify the agent's work or prevent tests that overfit. P0's concern remains fully live. | **Mixed.** Asking for tests is cheap and useful, but a high Preflight score could be mistaken for verified quality. The UI calls the checks heuristic, yet the score and the success-criteria section can create false confidence. |
| **Human comprehension and educational guidance** | Layered quick score with three tops, deep-review issues with problem/suggestion, questions with why, assumptions, a rewritten prompt for comparison, Q&A history and a session-context manifest. No structured good-versus-bad teaching, no progress tracking, no dashboard of generated-code volume or review load. | **Partial.** The tool teaches by showing specific gaps and a concrete rewritten prompt, which is a form of good-versus-bad guidance. It does not provide P2's explicit practice tips or help P1 monitor the volume of generated code; supervision of agent output is outside the prompt-quality scope. | **Good for incidental learning; mixed for structured learning.** Notes are concise and the rewrite is a useful model. Too many notes can dilute the signal, and there is no progression or explanation of trade-offs. |

### Variant summary

| Variant | What it covers | Main gap | Ergonomics |
|---|---|---|---|
| **Panel local rules** | Ambiguity, missing success criteria, scope warnings, risk, placeholders and secrets; free and instant; findings feed the send gate and are not displayed as notes. | No context, and known false positives from the placeholder rule and short complete commands. No quick-task skip. | **Good for non-intrusiveness.** Advisory, fast and ignorable, but noisy. |
| **Panel deep review** | Bounded context from files, git diff, diagnostics, session slice, instructions, Q&A, fresh quick score and ranked missing-leaf attributes; questions and assumptions; session-context manifest. | Requires an explicit request, consent and `@` references by default. It does not read the current Claude Code chat automatically. | **Mixed.** Multi-step, paid and CLI-dependent, but transparent and optional. |
| **Improved prompt** | Structured Context/Change/Success rewrite from recorded answers and project facts. | The omit-never-invent contract is consistent across the spec, schema, UI and README. It is not revalidated after use. | **Mixed.** Concrete and useful, but the missing gap check reduces trust. |
| **Send gate** | Optional confirmation when local warnings remain; a fresh quick score when enabled. | Off by default; no cost estimate; the quick score stays local and sends no draft to a model provider. | **Mixed.** Low friction by default, but weak protection. |

## Gaps and explorations

No requirement is fully ablated.
Preflight covers the prompt-specification layer best: underspecified goals, lost context, task scope and educational guidance.
It does not cover the agent-workflow layer: human checkpoints, independent verification and supervision of generated code.

## Out of scope
The study targets simple development tasks, so clarification for long or expensive runs is outside its scope.
Exact identifier verification needs data access that conflicts with the lightweight priority. Model instruction adherence is outside a prompt checker. Goal discovery and knowledge acquisition are excluded: the user is assumed to have a clear intent and goal, and free-text answers cover missing knowledge. The legacy Claude Code hook is not part of this assessment.
