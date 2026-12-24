import "server-only";
import { type SchoolsDb } from "../access/in-schools";

/** Whoever that day's attendance says isn't here. Nobody, before it's taken. */
export async function listAway({
  classId,
  day,
  db,
}: {
  classId: string;
  day: Date;
  db: SchoolsDb;
}): Promise<Set<string>> {
  const marks = await db.attendanceMark.findMany({
    select: { enrollmentId: true },
    where: { classId, meaning: { in: ["excused", "notExpected", "unexcused"] }, roll: { day } },
  });

  return new Set(marks.map(({ enrollmentId }) => enrollmentId));
}
