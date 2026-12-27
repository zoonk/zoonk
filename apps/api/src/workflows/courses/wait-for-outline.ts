import { getRun } from "workflow/api";
import { waitForRun } from "../_shared/run-token";
import { type CourseOutlineResult } from "./course-outline-workflow";

async function readNextOutlineRunStep(runId: string): Promise<string | null> {
  "use step";

  const result = await getRun<CourseOutlineResult>(runId).returnValue;
  return "nextRunId" in result ? (result.nextRunId ?? null) : null;
}

/** An outline that joined another run hands what's still missing to a next one, waited for too. */
export async function waitForOutline(runId: string): Promise<void> {
  if (!(await waitForRun(runId))) {
    return;
  }

  const nextRunId = await readNextOutlineRunStep(runId);

  if (nextRunId) {
    await waitForOutline(nextRunId);
  }
}
