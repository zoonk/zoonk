import "server-only";
import { db } from "@zoonk/db";
import { type PointCourse } from "../trainings/points/read-points";
import { findLook, openWork } from "./course-work";
import { type NotHeld, holdCourse } from "./hold-writing";

/**
 * Internal workflow bridge: a hold to look at a course again. `notOwed` once somebody else did, or is about to. The ask
 * that just wrote its lessons is `going`: it looks at them past a full limit, since they're there already.
 */
export async function holdReading({
  going = false,
  requestId,
  ...course
}: PointCourse & { going?: boolean; requestId: string }): Promise<
  NotHeld | { holdId: string | null; status: "held" } | { status: "notOwed" }
> {
  const { courseId, organizationId } = course;

  return db.transaction(async (tx) => {
    if ((await findLook(tx, { ...course, by: requestId })) === null) {
      return { status: "notOwed" };
    }

    const held = await holdCourse(tx, {
      courseId,
      isLook: true,
      now: new Date(),
      payer: { kind: "company", organizationId },
      requestId,
      started: going,
    });

    if (held.status === "held" && !going) {
      await openWork(tx, { by: requestId, courseId, kind: "look", organizationId });
    }

    return held;
  });
}
