/** Which part of a good prompt a finding is about. */
export type Category =
  | "target" // where: file, function, component
  | "action" // what: a concrete change
  | "scope" // how much: bounded, one task
  | "done" // success criteria: expected behaviour, tests
  | "clarity" // vague wording, pronouns, placeholders
  | "risk" // destructive or production work
  | "privacy"; // secrets in the prompt

export type Severity = "info" | "warning" | "error";

/** Character offsets into the prompt, end exclusive. */
export interface Range {
  start: number;
  end: number;
}

export interface Finding {
  rule: string;
  category: Category;
  severity: Severity;
  message: string;
  range?: Range;
}

/** Four parts of the rule-tier score, 0–25 each. The rule tier keeps the four axes. */
export interface Dimensions {
  target: number;
  action: number;
  scope: number;
  done: number;
}

/** The five model-scored rubric axes, 0-20 each. Retired by the layered rubric (v3); kept until the flat contract retires. */
export type RubricAxis = "context" | "changeReq" | "target" | "scope" | "successCriterions";

/** Five parts of the model score, 0-20 each, summed to 0-100. Retired by the layered rubric. */
export interface RubricDimensions {
  context: number;
  changeReq: number;
  target: number;
  scope: number;
  successCriterions: number;
}

/** The six scored details of the layered rubric, 0-20 each. */
export type RubricDetail = "systemContext" | "taskContext" | "functional" | "nonFunctional" | "target" | "consequents";

export interface RubricDetailDimensions {
  systemContext: number;
  taskContext: number;
  functional: number;
  nonFunctional: number;
  target: number;
  consequents: number;
}

/** The three tops of the layered rubric, 0-20 each; the weighted total scales them 25/50/25. */
export type RubricTop = "context" | "changeReq" | "successCriterions";

export interface RubricTopDimensions {
  context: number;
  changeReq: number;
  successCriterions: number;
}

/** The attribute labels the reviewer judged present, per detail and for the proof top. */
export interface RubricLabels {
  systemContext: string[];
  taskContext: string[];
  functional: string[];
  nonFunctional: string[];
  target: string[];
  consequents: string[];
  successCriterions: string[];
}

export type Level = "trivial" | "clear" | "needs-work" | "vague";

/** The rule-based part of a review: what the rules found, plus the flags derived from them. */
export interface RuleReport {
  findings: Finding[];
  /** At most three clarifying questions, most important first. */
  questions: string[];
  /** True when the prompt contains the [preflight:skip] marker. */
  skipped: boolean;
  /** True when at least one finding has severity error. */
  hardBlock: boolean;
}

export interface Analysis extends RuleReport {
  level: Level;
  /** 0-100, sum of the dimensions. */
  score: number;
  dimensions: Dimensions;
  /** True when the prompt should not be sent as is. */
  shouldClarify: boolean;
}

/** How the draft names a path: plainly, or as a mention (`@path`), which resolves from a workspace folder. */
export type PathRefKind = "path" | "mention";

/** What the checker may know about the user's project. All optional. */
export interface WorkspaceContext {
  /** Whether a referenced path exists in the project. `ref` never starts with the @ of a mention; `kind` says whether it was one. */
  fileExists?(ref: string, kind: PathRefKind): boolean;
  /** Recently changed files (e.g. from git status), offered as candidates. */
  recentFiles?: string[];
}
