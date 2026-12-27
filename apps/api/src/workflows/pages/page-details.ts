import { startOnce, waitForRun } from "../_shared/run-token";
import { courseDetailsWorkflow, getCourseDetailsToken } from "../courses/course-details-workflow";

export type PageRunContext = { workflowRunId: string };

/** The page's copy, categories and picture; the course's own outline may be writing them already. */
export async function writePageDetails(courseId: string): Promise<void> {
  await waitForRun(
    await startOnce(courseDetailsWorkflow, [{ courseId }], getCourseDetailsToken(courseId)),
  );
}
