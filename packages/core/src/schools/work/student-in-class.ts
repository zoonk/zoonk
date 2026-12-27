import "server-only";
import { foundRow } from "@zoonk/db";
import { type SchoolActor } from "../access/define-school-capability";
import { type ReadsOf, type SchoolsDb } from "../access/in-schools";
import { openOn } from "../access/school-day";
import { type SchoolFacts } from "../access/school-facts";
import { yearRulesSchema } from "../places/year-schema";
import { listRoundTakers } from "../rounds/round-takers";

/** The enrollment a student works under in a class today, by the rule that lets them in: their last day counts. */
export async function findStudentInClass({
  classId,
  db,
  now,
  personId,
  school,
}: {
  classId: string | null;
  db: ReadsOf<"enrollments">;
  now: Date;
  personId: string;
  school: SchoolFacts;
}) {
  if (!classId) {
    return null;
  }

  const enrollment = await db.query.enrollments.findFirst({
    orderBy: { startsOn: "desc" },
    where: { ...openOn({ now, schools: [school] }), classId, personId },
    with: {
      schoolClass: { with: { year: { columns: { endsOn: true, rules: true, state: true } } } },
    },
  });

  if (!enrollment) {
    return null;
  }

  const { schoolClass, ...student } = enrollment;
  const { endsOn, rules, state } = schoolClass.year;

  const yearRules = yearRulesSchema.parse(rules);

  const grade = yearRules.stages
    .flatMap((stage) => stage.grades)
    .find(({ key }) => key === student.gradeKey);

  return {
    /** Null for a grade the year doesn't have, who then gets nothing that asks for an age. */
    age: grade?.age ?? null,
    isYearOpen: state === "open",
    rules: yearRules,
    student,
    yearEnds: endsOn,
  };
}

/** What a capability about a class or its work is given, for whoever is asking. */
export type SelfInClass = {
  actor: Pick<SchoolActor, "personId">;
  db: SchoolsDb;
  now: Date;
  school: SchoolFacts;
  target: { classId: string | null };
};

/** The same for whoever is asking, in the class it's about. */
export function findSelfInClass({ actor, db, now, school, target }: SelfInClass) {
  const { classId } = target;
  return findStudentInClass({ classId, db, now, personId: actor.personId, school });
}

/** A student whose work a teacher does for them, with what was given. Null when it isn't for them. */
export async function findGivenStudent({
  assignmentId,
  classId,
  db,
  enrollmentId,
}: {
  assignmentId: string;
  classId: string | null;
  db: ReadsOf<"assignments" | "enrollments">;
  enrollmentId: string;
}) {
  const enrollment = await db.query.enrollments.findFirst({ where: { id: enrollmentId } });

  const assignment = foundRow(
    await db.query.assignments.findFirst({ where: { id: assignmentId } }),
  );

  const { enrollmentIds, roundTestId } = assignment;
  const takers = roundTestId && (await listRoundTakers(db, [assignmentId])).get(assignmentId);

  const isForThem = takers
    ? takers.has(enrollmentId)
    : enrollmentIds.length === 0 || enrollmentIds.includes(enrollmentId);

  if (!enrollment || !isForThem || enrollment.classId !== classId) {
    return null;
  }

  const { personId } = enrollment;
  return { assignment, student: { classId: enrollment.classId, id: enrollmentId, personId } };
}
