import { describe, expect, it } from "vitest";
import { HANDLED_WORKFLOW_LOGS } from "./handled-workflow-logs";

function isIgnored(line: string) {
  return HANDLED_WORKFLOW_LOGS.some((pattern) => pattern.test(line));
}

describe("handled workflow logs", () => {
  it("drops the SDK lines for outcomes the run handles or reports itself", () => {
    const lines = [
      `[workflow-sdk] Encountered FatalError while executing step, bubbling up to parent workflow
  run    wrun_1 · sessionPreparationWorkflow
  step   start (@workflow/core/runtime/start@5.9.0)
HookConflictError: No run was created: workflow run "wrun_2" already owns this hook token`,
      `[workflow-sdk] Max retries reached, bubbling error to parent workflow
  run    wrun_1 · lessonContentWorkflow
  attempt 4`,
      `[workflow-sdk] Error while running workflow
  run    wrun_1 · lessonContentWorkflow
  errorCode USER_ERROR`,
      `[workflow-sdk] Run-ahead stopped: an event that could change the workflow landed below a speculative write
  run    wrun_1 · lessonContentWorkflow
  possibleLogCorruption true`,
    ];

    expect(lines.filter((line) => !isIgnored(line))).toStrictEqual([]);
  });

  it("keeps the SDK lines for failures nothing else reports, and the app's own logs", () => {
    const lines = [
      `[workflow-sdk] Step exceeded max retries
  run    wrun_1 · lessonContentWorkflow`,
      "[workflow-sdk] Step message exceeded max deliveries without starting",
      "[workflow-sdk] Workflow lifecycle onRunFailed hook threw",
      "[workflow-sdk] Fatal world contract error while recording workflow failure",
      "[Workflow Run Failed] lessonContentWorkflow (wrun_1): USER_ERROR",
      "Could not decide the claim questions of goal 1. Error while running workflow",
    ];

    expect(lines.filter((line) => isIgnored(line))).toStrictEqual([]);
  });
});
