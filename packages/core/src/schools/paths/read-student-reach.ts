import "server-only";
import { type SchoolActor } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { type SchoolFacts } from "../access/school-facts";
import { readTheirAreas } from "../day/their-subjects";
import { type May, liveRole } from "../roles/role-rules";

/**
 * What somebody may read of what one student said: the subjects of the class they're in that are this person's, and
 * tests only for whoever sees the class's work. Whoever helps this one student has all of their subjects.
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
  const [theirs, helps, subjects] = await Promise.all([
    readTheirAreas({ classId, db, now, personId: actorId, school }),
    db.query.schoolRoles.findFirst({
      columns: { id: true },
      where: { ...liveRole(now), personId: actorId, studentId: personId },
    }),
    db.query.classSubjects.findMany({ orderBy: { id: "asc" }, where: { classId } }),
  ]);

  const [isTheirs, isGiven] = [
    theirs({ area: "learning" }),
    theirs({ action: "change", area: "work" }),
  ];

  return {
    maySeeTests: may("see", "work"),
    subjects: subjects
      .filter(({ id }) => helps !== undefined || isTheirs(id))
      .map((subject) => ({ ...subject, mayGive: may("change", "work") && isGiven(subject.id) })),
  };
}

export type StudentReach = Awaited<ReturnType<typeof readStudentReach>>;
