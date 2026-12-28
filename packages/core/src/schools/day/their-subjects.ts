import "server-only";
import { type SchoolAction, type SchoolArea } from "../access/areas";
import { type SchoolsDb } from "../access/in-schools";
import { getRoleAccess } from "../access/roles";
import { type SchoolFacts } from "../access/school-facts";
import { liveRole } from "../roles/role-rules";

/** Subjects of a class that name a teacher, and not this one. */
async function listOthers({
  classId,
  db,
  now,
  own,
}: {
  classId: string;
  db: SchoolsDb;
  now: Date;
  own: ReadonlySet<string | null>;
}): Promise<Set<string | null>> {
  const named = await db.query.schoolRoles.findMany({
    columns: { classSubjectId: true },
    where: { ...liveRole(now), classSubject: { classId }, role: "teacher" },
  });

  return new Set(named.map(({ classSubjectId }) => classSubjectId).filter((id) => !own.has(id)));
}

/**
 * Which of a class's subjects are this person's: all of them, unless they're there for one, and for whoever has the
 * whole class as its teacher, all that name nobody else. Only roles that give the area count, so a counselor who
 * also teaches mathematics reads the marks of mathematics alone.
 */
export async function readTheirSubjects({
  action = "see",
  area,
  classId,
  db,
  now,
  personId,
  school,
}: {
  /** A change asks for `change`: a job that only looks at the whole class widens nothing somebody may write. */
  action?: SchoolAction;
  area: SchoolArea;
  classId: string;
  db: SchoolsDb;
  now: Date;
  personId: string;
  school: Pick<SchoolFacts, "settings">;
}): Promise<(classSubjectId: string) => boolean> {
  const held = await db.query.schoolRoles.findMany({
    where: {
      AND: [
        liveRole(now),
        { OR: [{ reach: "school" }, { classId }, { classSubject: { classId } }] },
      ],
      personId,
    },
  });

  const roles = held.filter(({ role }) => {
    const access = getRoleAccess({ role, roles: school.settings.roles })[area];
    return action === "change" ? access === "change" : access !== undefined;
  });

  const ids = new Set(roles.map(({ classSubjectId }) => classSubjectId));
  const whole = roles.filter(({ reach }) => reach !== "classSubject");

  if (whole.length === 0) {
    return (classSubjectId) => ids.has(classSubjectId);
  }

  // A substitute takes them all, since whoever they stand in for is still named.
  const others = whole.every(({ reach, role }) => reach === "schoolClass" && role === "teacher")
    ? await listOthers({ classId, db, now, own: ids })
    : new Set<string | null>();

  return (classSubjectId) => !others.has(classSubjectId);
}
