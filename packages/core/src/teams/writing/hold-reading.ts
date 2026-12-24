import "server-only";
import { prisma } from "@zoonk/db";
import { openWork } from "./course-work";
import { holdCourse } from "./hold-writing";

/** Internal workflow bridge: a hold for reading a course's changed documents, from when nobody new is given it. */
export function holdReading({
  courseId,
  organizationId,
  requestId,
}: {
  courseId: string;
  organizationId: string;
  requestId: string;
}): ReturnType<typeof holdCourse> {
  return prisma.$transaction(async (tx) => {
    const payer = { kind: "company", organizationId } as const;
    const held = await holdCourse(tx, { now: new Date(), payer, requestId });

    if (held.status === "held") {
      await openWork(tx, { by: requestId, courseId, organizationId });
    }

    return held;
  });
}
