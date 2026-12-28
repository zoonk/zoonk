import { getRun } from "workflow/api";
import { waitForRun } from "../_shared/run-token";
import { type CourseOutlineResult } from "./course-outline-run";

async function readNextOutlineRunStep(runId: string): Promise<string | null> {
  "use step";

  const result = await getRun<CourseOutlineResult>(runId).returnValue;
  return "nextRunId" in result ? (result.nextRunId ?? null) : null;
}

/**
 * An outline that joined another run hands what's still missing to a next one, waited for too.
 * False when one of them failed.
 */
export async function waitForOutline(runId: string): Promise<boolean> {
  if (!(await waitForRun(runId))) {
    return false;
  }

  const nextRunId = await readNextOutlineRunStep(runId);
  return nextRunId ? waitForOutline(nextRunId) : true;
}
