import { type TeamsJob } from "@zoonk/core/teams/jobs";
import { type PointCourse } from "@zoonk/core/teams/trainings/points/read-points";
import { settleHoldStep } from "../brands/steps/hold-steps";
import { lookAtCourse } from "./course-points";
import { findPointCourseStep } from "./steps/point-steps";
import { closeWorkStep } from "./steps/writing-steps";

/** On a hold and an ask that are already there, and end with it. */
export async function lookAgain({
  course,
  holdId,
  requestId,
}: {
  course: PointCourse;
  holdId: string | null;
  requestId: string;
}): Promise<void> {
  try {
    await lookAtCourse({ analytics: holdId ? { holdId } : undefined, by: requestId, course });
  } finally {
    if (holdId) {
      await settleHoldStep(holdId);
    }

    await closeWorkStep({ ...course, by: requestId });
  }
}

export async function checkCourse({
  courseId,
  holdId,
  requestId,
}: Pick<Extract<TeamsJob, { job: "checkCourse" }>, "courseId" | "holdId" | "requestId">) {
  const course = await findPointCourseStep(courseId);

  if (course) {
    await lookAgain({ course, holdId, requestId });
  }
}
