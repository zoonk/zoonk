import "server-only";
import { type ReadsOf } from "../access/in-schools";
import { openOn } from "../access/school-day";
import { type SchoolFacts } from "../access/school-facts";
import { yearRulesSchema } from "../places/year-schema";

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
