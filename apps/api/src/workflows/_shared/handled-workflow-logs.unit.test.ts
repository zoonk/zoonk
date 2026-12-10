import { describe, expect, it } from "vitest";
import { HANDLED_WORKFLOW_LOGS } from "./handled-workflow-logs";

function isIgnored(line: string) {
  return HANDLED_WORKFLOW_LOGS.some((pattern) => pattern.test(line));
}

describe("handled workflow logs", () => {
  it("drops the SDK lines for conditions a run recovers from", () => {
    const lines = [
      `[workflow-sdk] Encountered FatalError while executing step, bubbling up to parent workflow
  run    wrun_1
  step   — · start (@workflow/core/runtime/start@5.9.0)
HookConflictError: No run was created: workflow run "wrun_2" already owns this hook token
╰▶ docs: https://workflow-sdk.dev/err/hook-conflict`,
      `[workflow-sdk] Run-ahead stopped: an event that could change the workflow landed below a speculative write
  run    wrun_1 · lessonContentWorkflow
  possibleLogCorruption true`,
    ];

    expect(lines.filter((line) => !isIgnored(line))).toStrictEqual([]);
  });

  it("keeps step and run failures a workflow may not report itself", () => {
    const lines = [
      `[workflow-sdk] Encountered FatalError while executing step, bubbling up to parent workflow
  run    wrun_1
  step   — · renderPdfPagesStep
FatalError: The upload's pages couldn't be read`,
      `[workflow-sdk] Encountered FatalError while executing step, bubbling up to parent workflow
  run    wrun_1
  step   — · saveBlueprintStep
FatalError: Could not save after HookConflictError: a message that only quotes one`,
      `[workflow-sdk] Max retries reached, bubbling error to parent workflow
  run    wrun_1
  step   — · renderPdfPagesStep`,
      `[workflow-sdk] Error while running workflow
  run    wrun_1 · levelTestBankWorkflow
StreamedRunFailureError: The question bank isn't ready`,
      "[workflow-sdk] Step exceeded max retries",
    ];

    expect(lines.filter((line) => isIgnored(line))).toStrictEqual([]);
  });
});
