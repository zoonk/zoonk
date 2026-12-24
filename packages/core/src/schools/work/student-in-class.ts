import "server-only";
import { type SchoolsDb } from "../access/in-schools";
import { goingPast } from "../people/enroll";
import { yearRulesSchema } from "../places/year-schema";

/** The enrollment a student works under in a class today. The runner already checked it's open. */
export async function findStudentInClass({
  classId,
  db,
  personId,
}: {
  classId: string | null;
  db: Pick<SchoolsDb, "enrollment">;
  personId: string;
}) {
  const enrollment = await db.enrollment.findFirst({
    include: {
      schoolClass: { include: { year: { select: { endsOn: true, rules: true, state: true } } } },
    },
    orderBy: { startsOn: "desc" },
    where: { ...goingPast(db, new Date(0)), classId: classId ?? undefined, personId },
  });

  if (!classId || !enrollment) {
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
