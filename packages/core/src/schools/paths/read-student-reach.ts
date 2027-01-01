import "server-only";
import { type SchoolArea } from "../access/areas";
import { type SchoolActor } from "../access/define-school-capability";
import { HELPER_ROLE } from "../access/grants";
import { type SchoolsDb } from "../access/in-schools";
import { getRoleAccess } from "../access/roles";
import { type SchoolFacts } from "../access/school-facts";
import { readTheirAreas } from "../day/their-subjects";
import { type May, liveRole } from "../roles/role-rules";

/** What somebody's roles for this one student alone give them, which no class's own roles say. */
async function readOneStudentAreas({
  db,
  now,
  personId,
  school: { settings },
  staffId,
}: {
  db: SchoolsDb;
  now: Date;
  personId: string;
  school: Pick<SchoolFacts, "settings">;
  staffId: string;
}): Promise<(area: SchoolArea) => boolean> {
  const held = await db.query.schoolRoles.findMany({
    columns: { role: true },
    where: { ...liveRole(now), personId: staffId, reach: "student", studentId: personId },
  });

  return (area) =>
    held.some(
      ({ role }) =>
        role !== HELPER_ROLE && getRoleAccess({ role, roles: settings.roles })[area] !== undefined,
    );
}

/**
 * What somebody may read of what one student said: the subjects of the class they're in that are this person's, each
 * with whether its tests are too. Whoever is there for this one student has all of their subjects.
 */
export async function readStudentReach({
  actor: { personId: actorId },
  classId,
  db,
  may,
  now,
  personId,
  school,
}: {
  actor: Pick<SchoolActor, "personId">;
  classId: string;
  db: SchoolsDb;
  may: May;
  now: Date;
  personId: string;
  school: SchoolFacts;
}) {
  const [theirs, helpsWith, subjects] = await Promise.all([
    readTheirAreas({ classId, db, now, personId: actorId, school }),
    readOneStudentAreas({ db, now, personId, school, staffId: actorId }),
    db.query.classSubjects.findMany({ orderBy: { id: "asc" }, where: { classId } }),
  ]);

  const [isTheirs, isSeen, isGiven] = [
    theirs({ area: "learning" }),
    theirs({ area: "work" }),
    theirs({ action: "change", area: "work" }),
  ];

  return {
    subjects: subjects
      .filter(({ id }) => helpsWith("learning") || isTheirs(id))
      .map((subject) => ({
        ...subject,
        mayGive: may("change", "work") && isGiven(subject.id),
        seesTests: may("see", "work") && (helpsWith("work") || isSeen(subject.id)),
      })),
  };
}

export type StudentReach = Awaited<ReturnType<typeof readStudentReach>>;
