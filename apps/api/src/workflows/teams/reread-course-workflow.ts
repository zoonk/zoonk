import { type PointCourse } from "@zoonk/core/teams/trainings/points/read-points";
import { getWorkflowMetadata } from "workflow";
import { waitForRunToken } from "../_shared/run-token";
import { lookAgain } from "./check-course";
import { holdReadingStep } from "./steps/writing-steps";

/**
 * One at a time for a course, so the last to end read the last text. With no room on the bill it's still owed: the
 * next day tries again, and so does whoever presses.
 */
export async function rereadCourseWorkflow(course: PointCourse): Promise<void> {
  "use workflow";

  const { workflowRunId: requestId } = getWorkflowMetadata();
  await waitForRunToken(`teams-course-reading:${course.courseId}`);
  const held = await holdReadingStep({ ...course, requestId });

  if (held.status === "held") {
    await lookAgain({ course, holdId: held.holdId, requestId });
  }
}
