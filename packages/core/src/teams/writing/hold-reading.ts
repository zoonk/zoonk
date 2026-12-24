import "server-only";
import { prisma } from "@zoonk/db";
import { type PointCourse } from "../trainings/points/read-points";
import { findOwedLook, openWork } from "./course-work";
import { type NotHeld, holdCourse } from "./hold-writing";

/** Internal workflow bridge: a hold to look at a course again. `notOwed` once somebody else did, or is about to. */
export async function holdReading({
  requestId,
  ...course
}: PointCourse & { requestId: string }): Promise<
  NotHeld | { holdId: string | null; status: "held" } | { status: "notOwed" }
> {
  const { courseId, organizationId } = course;
  const { check, reading } = await findOwedLook({ ...course, by: requestId });

  if (!check && !reading) {
    return { status: "notOwed" };
  }

  return prisma.$transaction(async (tx) => {
    const payer = { kind: "company", organizationId } as const;
    const held = await holdCourse(tx, { now: new Date(), payer, requestId });

    if (held.status === "held") {
      await openWork(tx, { by: requestId, courseId, organizationId });
    }

    return held;
  });
}
