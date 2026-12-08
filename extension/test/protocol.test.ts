import { readFileSync } from "node:fs";
import * as path from "node:path";
import { describe, expect, it } from "vitest";
import { MAX_INPUT_CHARS, PROTOCOL_VERSION, parseWebviewMessage } from "../src/protocol";

describe("parseWebviewMessage", () => {
  it.each([
    [{ type: "ready", version: PROTOCOL_VERSION }],
    [{ type: "input", text: "" }],
    [{ type: "input", text: "Add a test" }],
    [{ type: "enhance" }], [{ type: "deepReview" }], [{ type: "improve" }],
    [{ type: "useImproved" }], [{ type: "send" }], [{ type: "copy" }],
    [{ type: "newTask" }],
    [{ type: "openTask", taskId: "t1" }],
    [{ type: "deleteTask", taskId: "t1" }],
    [{ type: "renameTask", taskId: "t1", title: "Auth login work" }],
    [{ type: "feedbackAction", action: "set-cli-path" }],
    [{ type: "answers", draftId: "d1", answers: [{ id: "q1", skip: true }] }],
    [{ type: "amendOptions", draftId: "d1", questionId: "q1" }],
    [{ type: "amendAnswer", draftId: "d1", questionId: "q1", text: "src/b.ts", option: 1 }],
    [{ type: "amendAnswer", draftId: "d1", questionId: "q1", skip: true }],
    [{ type: "deleteAnswer", draftId: "d1", questionId: "q1" }],
  ])("accepts %j", (m) => {
    expect(parseWebviewMessage(m)).toEqual({ ok: true, message: m });
  });

  it.each([
    [null, "not-an-object"],
    ["send", "not-an-object"],
    [["send"], "not-an-object"],
    [{}, "missing-type"],
    [{ type: 7 }, "missing-type"],
    [{ type: "unknown" }, "unknown-type"],
    [{ type: "toString" }, "unknown-type"],
    [{ type: "ready" }, "version-mismatch"],
    [{ type: "ready", version: PROTOCOL_VERSION + 1 }, "version-mismatch"],
    [{ type: "input" }, "input.text-not-string"],
    [{ type: "input", text: 3 }, "input.text-not-string"],
    [{ type: "input", text: "x".repeat(MAX_INPUT_CHARS + 1) }, "input.text-too-long"],
    [{ type: "feedbackAction", action: "rm -rf" }, "feedbackAction.unknown-action"],
    [{ type: "feedbackAction", action: "toString" }, "feedbackAction.unknown-action"],
    [{ type: "answers", answers: [] }, "answers.draftId-not-string"],
    [{ type: "answers", draftId: "d1", answers: "all" }, "answers.answers-not-array"],
    [{ type: "openTask" }, "openTask.taskId-not-string"],
    [{ type: "openTask", taskId: 7 }, "openTask.taskId-not-string"],
    [{ type: "deleteTask" }, "deleteTask.taskId-not-string"],
    [{ type: "deleteTask", taskId: 7 }, "deleteTask.taskId-not-string"],
    [{ type: "renameTask", taskId: "t1" }, "renameTask.title-not-string"],
    [{ type: "renameTask", title: "Auth" }, "renameTask.taskId-not-string"],
    [{ type: "amendOptions" }, "amendOptions.draftId-not-string"],
    [{ type: "amendOptions", draftId: "d1" }, "amendOptions.questionId-not-string"],
    [{ type: "amendOptions", draftId: "d1", questionId: 7 }, "amendOptions.questionId-not-string"],
    [{ type: "amendAnswer" }, "amendAnswer.draftId-not-string"],
    [{ type: "amendAnswer", draftId: "d1" }, "amendAnswer.questionId-not-string"],
    [{ type: "deleteAnswer" }, "deleteAnswer.draftId-not-string"],
    [{ type: "deleteAnswer", draftId: "d1" }, "deleteAnswer.questionId-not-string"],
  ])("rejects %j as %s", (m, reason) => {
    expect(parseWebviewMessage(m)).toEqual({ ok: false, reason });
  });

  it("drops unknown extra fields", () => {
    expect(parseWebviewMessage({ type: "send", text: "secret" })).toEqual({ ok: true, message: { type: "send" } });
  });
});

it("panel.js uses the same protocol version", () => {
  const script = readFileSync(path.join(__dirname, "../media/panel.js"), "utf8");
  expect(script).toContain(`const PROTOCOL_VERSION = ${PROTOCOL_VERSION};`);
  expect(script).toContain('{ type: "ready", version: PROTOCOL_VERSION }');
});
