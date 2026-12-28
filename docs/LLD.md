# Preflight LLD

This low-level design describes the active panel.
The formulas, algorithms, training and data contracts live in [DESIGN.md](DESIGN.md).
The high-level architecture lives in [ARCHITECTURE.md](ARCHITECTURE.md).
The code is authoritative.

## Architecture

The panel owns the draft, task and review state.
Local rule checks run on input and feed the send gate.
Quick scoring runs in a local worker thread with no model call.
Deep review and improve prompt call the configured model provider through the CLI adapter.
Persistence uses JSONL repositories under VS Code global storage.

```mermaid
flowchart TB
  subgraph Local["Local path"]
    P[PromptPanel] --> AR[analyzeRules]
    AR --> GATE[Send gate findings]
    P --> TC[LearnedTierClient]
    TC --> W[Learned worker thread]
    W --> ENG[core learned engine]
    ENG --> RUB[Layered rubric]
    ENG --> MISS[Missing-leaf ranking]
    RUB --> QS[LayeredScoreReport]
    MISS --> MLA[missingLeafAttributes]
  end
  subgraph Model["Explicit model path"]
    P --> FB[FeedbackService.deep]
    FB --> CA[Context assembler and instruction loader]
    FB --> DP[buildDeepPrompt]
    DP --> MP[Claude or Codex CLI]
    MP --> DR[DeepReview]
    P --> IM[Improve prompt]
    IM --> MP
    MP --> IP[ImprovedPrompt]
  end
  QS --> FB
  MLA --> FB
  QS --> GATE
  GATE --> SEND[Send handoff]
  DR --> UI[Deep review view]
  DR --> IM
  P --> TASKS[Task, review, question, send and study repositories]
```

## Objects

The panel holds the current draft, task, quick score, deep review, questions, Q&A history and improved prompt.
The task store persists draft snapshots, reviews, questions, rewrites and send records.
The quick worker returns `LearnedQuickMap`.
The panel converts it into `LayeredScoreReport`.
The deep review returns `DeepReview` and stores a `DeepReviewRecord`.
Question answers, skips, amendments and deletions are later events with the same question id.
The improved prompt is a separate result and changes the draft only when the user applies it.

```mermaid
flowchart LR
  panel["PromptPanel"] --> draft["PromptDraft and Task"]
  panel --> quick["LayeredScoreReport"]
  panel --> missing["missingLeafAttributes"]
  panel --> deep["DeepReviewRecord"]
  panel --> qa["Question events"]
  panel --> improved["ImprovedPrompt"]
  panel --> rules["RuleReport"]
  panel --> send["SendRecord"]
  quick --> rubric["Rubric tops, details and labels"]
  quick --> queue["Ranked missing leaves"]
  queue --> missing
  deep --> manifest["ContextManifest"]
  deep --> qa
  send --> rules
  send --> quick
```

## Sequence

Typing runs local rules and schedules the quick worker after a 1,200 ms pause.
Deep review requests missing-leaf attributes from the same local worker, assembles context and calls the model once.
Answers are saved without a model call.
The next deep review sees the saved Q&A.
Improve prompt calls the model separately.
Send refreshes a stale quick score locally inside an 8-second deadline when the send gate is enabled.

```mermaid
sequenceDiagram
  participant U as User
  participant P as PromptPanel
  participant L as Local learned worker
  participant R as analyzeRules
  participant F as deepFeedback
  participant M as Model provider
  participant S as Repositories
  U->>P: type draft
  P->>R: analyzeRules(draft)
  R-->>P: findings and questions
  P->>L: analyzeDraft(draft) after pause
  L-->>P: LearnedQuickMap
  P->>S: save quick score and debug record
  U->>P: Deep review
  P->>L: analyzeDraft(draft) for missing leaves
  L-->>P: ranked missingLeafAttributes
  P->>F: deep(draft, context, Q&A, quick score, missing leaves)
  F->>M: buildDeepPrompt then complete
  M-->>F: DeepReview JSON
  F->>S: save review and questions
  F-->>P: DeepReviewRecord
  U->>P: Submit answers
  P->>S: append question answer events
  U->>P: Improve prompt
  P->>M: buildImprovedPromptRequest then complete
  M-->>P: ImprovedPrompt
  U->>P: Send
  P->>R: analyzeRules(draft)
  P->>L: refresh stale quick score when gated
  P->>S: save send record and study send event
```

## Activity

Local rules and quick scoring stay local.
Deep review loops over saved answers and never writes the improved prompt.
Improve prompt runs only on an explicit request.
The send gate confirms on a low quick score or local warnings and never blocks on a missing score.

```mermaid
flowchart TB
  A([Type draft]) --> B[Run local rule checks]
  B --> C[Schedule local quick score]
  C --> D[Show layered quick score]
  D --> E{Deep review?}
  E -- yes --> F[Build context and ranked missing leaves]
  F --> G[Call model once]
  G --> H[Show issues, questions and assumptions]
  H --> I{User answers?}
  I -- yes --> J[Save answer events]
  J --> E
  I -- no --> K{Improve prompt?}
  E -- no --> K
  K -- yes --> L[Call model and show improved prompt]
  L --> M[Apply only on Use this prompt]
  K -- no --> N{Send?}
  M --> N
  N -- yes --> O{Audit gate enabled?}
  O -- yes --> P[Refresh stale quick score locally]
  P --> Q[GatePolicy decision]
  Q -- confirm --> R[Confirm dialog]
  Q -- send --> S[Send handoff]
  R --> S
  O -- no --> S
```

## Contracts

`core/src/schema.ts` defines the versioned reply and view contracts.
`docs/DESIGN.md` defines the formulas, algorithms and field meanings.
The session context view hides sources with nothing to include and nothing to report.
The quick worker makes no network call and has no model dependency.
The deep and improve calls use the provider adapter that neutralises `@` mentions in stdin and spawns in an empty temporary directory.
