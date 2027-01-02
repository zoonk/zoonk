import "server-only";
import { type SchoolAction, type SchoolArea } from "../access/areas";
import { type SchoolsDb } from "../access/in-schools";
import { getRoleAccess } from "../access/roles";
import { type SchoolFacts } from "../access/school-facts";
import { liveRole } from "../roles/role-rules";

type Asked = {
  classId: string;
  db: SchoolsDb;
  now: Date;
  personId: string;
  school: Pick<SchoolFacts, "settings">;
};

type AskedArea = {
  /** A change asks for `change`: a job that only looks at the whole class widens nothing somebody may write. */
  action?: SchoolAction;
  area: SchoolArea;
};

/**
 * Which of a class's subjects are this person's, for any area: all of them, unless they're there for one, and for
 * whoever has the whole class as its teacher, all that name nobody else. Only roles that give the area count, so a
 * counselor who also teaches mathematics reads the marks of mathematics alone.
 */
export async function readTheirAreas({ classId, db, now, personId, school }: Asked) {
  const [held, named] = await Promise.all([
    db.query.schoolRoles.findMany({
      where: {
        AND: [
          liveRole(now),
          { OR: [{ reach: "school" }, { classId }, { classSubject: { classId } }] },
        ],
        personId,
      },
    }),
    db.query.schoolRoles.findMany({
      columns: { classSubjectId: true },
      where: { ...liveRole(now), classSubject: { classId }, role: "teacher" },
    }),
  ]);

  return ({ action = "see", area }: AskedArea): ((classSubjectId: string) => boolean) => {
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
    const areOthersOut = whole.every(
      ({ reach, role }) => reach === "schoolClass" && role === "teacher",
    );

    return (classSubjectId) =>
      !areOthersOut ||
      ids.has(classSubjectId) ||
      named.every((other) => other.classSubjectId !== classSubjectId);
  };
}

/** The same for one area. */
export async function readTheirSubjects({
  action,
  area,
  ...asked
}: Asked & AskedArea): Promise<(classSubjectId: string) => boolean> {
  const inArea = await readTheirAreas(asked);
  return inArea({ action, area });
}
