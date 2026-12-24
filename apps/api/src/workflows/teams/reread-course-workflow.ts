import { type PointCourse } from "@zoonk/core/teams/trainings/points/read-points";
import { getWorkflowMetadata, sleep } from "workflow";
import { repeatUntil } from "../_shared/repeat-until";
import { waitForRunToken } from "../_shared/run-token";
import { settleHoldStep } from "../brands/steps/hold-steps";
import { placeCoursePoints, readCoursePoints } from "./course-points";
import { holdReadingStep } from "./steps/writing-steps";
import { MAX_ROOM_WAITS, ROOM_WAIT } from "./write-named-lessons";

/**
 * Reads only the pages that changed. What they say another way now opens again in the course, and until this ends
 * nobody new is given it. One at a time for a course, so the last to end read the last text.
 */
export async function rereadCourseWorkflow(course: PointCourse): Promise<void> {
  "use workflow";

  const { workflowRunId } = getWorkflowMetadata();
  await waitForRunToken(`teams-course-reading:${course.courseId}`);

  const held = await repeatUntil({
    done: ({ status }) => status !== "limitFull" && status !== "paused",
    run: () => holdReadingStep({ ...course, requestId: workflowRunId }),
    times: MAX_ROOM_WAITS,
    wait: () => sleep(ROOM_WAIT),
  });

  if (held.status !== "held" || !held.holdId) {
    return;
  }

  const { holdId } = held;

  try {
    await readCoursePoints({ analytics: { holdId }, course });
    await placeCoursePoints({ analytics: { holdId }, course });
  } finally {
    await settleHoldStep(holdId);
  }
}
