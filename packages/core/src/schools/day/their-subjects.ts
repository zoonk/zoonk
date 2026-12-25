import "server-only";
import { type Filter } from "@zoonk/db";
import { type SchoolArea } from "../access/areas";
import { type SchoolsDb } from "../access/in-schools";
import { getRoleAccess } from "../access/roles";
import { type SchoolFacts } from "../access/school-facts";

/** Roles someone has today. */
export function heldOn(now: Date) {
  return {
    OR: [{ endsAt: { isNull: true } }, { endsAt: { gt: now } }],
    startsAt: { lte: now },
  } satisfies Filter<"schoolRoles">;
}

/**
 * Which of a class's subjects are this person's: all of them, unless they're there for one. Only roles that
 * give the area count, so a counselor who also teaches mathematics reads the marks of mathematics alone.
 */
export async function readTheirSubjects({
  area,
  classId,
  db,
  now,
  personId,
  school,
}: {
  area: SchoolArea;
  classId: string;
  db: SchoolsDb;
  now: Date;
  personId: string;
  school: Pick<SchoolFacts, "settings">;
}): Promise<(classSubjectId: string) => boolean> {
  const held = await db.query.schoolRoles.findMany({
    where: {
      AND: [heldOn(now), { OR: [{ reach: "school" }, { classId }, { classSubject: { classId } }] }],
      personId,
    },
  });

  const changes = Object.fromEntries(
    Object.entries(school.settings.roles).map(([role, { access }]) => [role, access]),
  );

  const roles = held.filter(({ role }) => getRoleAccess({ changes, role })[area] !== undefined);
  const hasAll = roles.some(({ reach }) => reach !== "classSubject");
  const ids = new Set(roles.map(({ classSubjectId }) => classSubjectId));
  return (classSubjectId) => hasAll || ids.has(classSubjectId);
}
