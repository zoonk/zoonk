import { type TeamsJob } from "@zoonk/core/teams/jobs";
import { type PointCourse } from "@zoonk/core/teams/trainings/points/read-points";
import { underHold } from "../brands/under-hold";
import { lookAtCourse } from "./course-points";
import { findPointCourseStep } from "./steps/point-steps";
import { closeWorkStep, holdReadingStep } from "./steps/writing-steps";

type Look = { course: PointCourse; holdId: string | null; requestId: string };

/** Paid once every rule was looked for, when that told the company anything. */
const lookOnHold = ({ course, holdId, requestId }: Look): Promise<void> =>
  underHold(holdId, async (onMade) => {
    const analytics = holdId ? { holdId } : undefined;

    if (await lookAtCourse({ analytics, by: requestId, course })) {
      onMade();
    }
  });

/**
 * What the ask that wrote a course's lessons ends with, on a hold of its own: it can fail without them, and is then
 * still owed. A course that's free has none.
 */
export async function lookWithHold({
  course,
  isPaid,
  requestId,
}: Omit<Look, "holdId"> & { isPaid: boolean }): Promise<void> {
  const held = isPaid ? await holdReadingStep({ ...course, going: true, requestId }) : null;

  if (!held || held.status === "held" || held.status === "notOwed") {
    const holdId = held?.status === "held" ? held.holdId : null;
    await lookOnHold({ course, holdId, requestId });
  }
}

/** On a hold and an ask that are already there, and end with it. */
export async function lookAgain(look: Look): Promise<void> {
  try {
    await lookOnHold(look);
  } finally {
    await closeWorkStep({ ...look.course, by: look.requestId });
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
