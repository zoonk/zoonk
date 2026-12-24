import "server-only";
import { prisma } from "@zoonk/db";
import { holdCourse } from "./hold-writing";

/** Internal workflow bridge: what reading a course's changed documents may cost its company. */
export function holdReading({
  organizationId,
  requestId,
}: {
  organizationId: string;
  requestId: string;
}): ReturnType<typeof holdCourse> {
  return prisma.$transaction((tx) =>
    holdCourse(tx, { now: new Date(), payer: { kind: "company", organizationId }, requestId }),
  );
}
