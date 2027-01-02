import { getRun } from "workflow/api";
import { type ContentAnalytics } from "../../_shared/content-analytics";
import { startOnce, waitForRun } from "../../_shared/run-token";
import { findGoalCourseStep } from "./steps/course-steps";
import {
  type WriteCourseInput,
  type WriteCourseResult,
  getWritingToken,
  writeCourseWorkflow,
} from "./write-course-workflow";

export function startWriting(input: WriteCourseInput): Promise<string> {
  return startOnce(writeCourseWorkflow, [input], getWritingToken(input.target));
}

async function readWritingStatusStep(runId: string) {
  "use step";

  const { status } = await getRun<WriteCourseResult>(runId).returnValue;
  return status;
}

/** Whether its lessons are named. A course archived meanwhile has none, and its run still ends well. */
export async function waitForWriting(runId: string): Promise<boolean> {
  return (await waitForRun(runId)) && (await readWritingStatusStep(runId)) === "ready";
}

/** A job's or a team's plan is its course's chapter, so it waits until that chapter has its lessons. */
export async function waitForGoalCourse({
  analytics,
  goalId,
}: {
  analytics: ContentAnalytics;
  goalId: string;
}): Promise<void> {
  const written = await findGoalCourseStep(goalId);

  if (!written || written.course.status === "completed") {
    return;
  }

  const runId = await startWriting({ analytics, target: written.target });

  // Longer than that course waits for the one it opens on (`nameCulture`).
  if (!(await waitForRun(runId, "5s"))) {
    throw new Error("The lessons of this course couldn't be named.");
  }
}
