import "server-only";
import { type SchoolsDb } from "../access/in-schools";

/** Roles someone has today. */
export function heldOn(now: Date) {
  return { OR: [{ endsAt: null }, { endsAt: { gt: now } }], startsAt: { lte: now } };
}

/** Which of a class's subjects are this person's: all of them, unless they're there for one. */
export async function readTheirSubjects({
  classId,
  db,
  now,
  personId,
}: {
  classId: string;
  db: SchoolsDb;
  now: Date;
  personId: string;
}): Promise<(classSubjectId: string) => boolean> {
  const roles = await db.schoolRole.findMany({
    where: {
      AND: [heldOn(now), { OR: [{ reach: "school" }, { classId }, { classSubject: { classId } }] }],
      personId,
    },
  });

  const hasAll = roles.some(({ reach }) => reach !== "classSubject");
  const ids = new Set(roles.map(({ classSubjectId }) => classSubjectId));
  return (classSubjectId) => hasAll || ids.has(classSubjectId);
}
