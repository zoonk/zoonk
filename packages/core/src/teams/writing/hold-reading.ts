import "server-only";
import { prisma } from "@zoonk/db";
import { holdCourse } from "./hold-writing";

/** Internal workflow bridge: a hold for reading a course's changed documents. */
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
