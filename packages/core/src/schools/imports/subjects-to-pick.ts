import "server-only";
import { type SchoolsDb } from "../access/in-schools";
import { type SchoolFacts } from "../access/school-facts";
import { listFirstSubjects } from "../classes/subject-keys";
import { type Place } from "../places/find-place";
import { listGradeNames } from "../places/read-grades";
import { type YearRules } from "../places/year-schema";
import { readCurrentRules } from "../years/current-rules";
import { makeClassKey } from "./existing-people";
import { type ImportContent } from "./import-content";
import { type ListClass } from "./list-contract";

/**
 * The subjects a teacher alone picks theirs from, for the classes their list makes. None for a school, whose classes
 * have every one of their grades', or for Duolingo's reports, which are about a language.
 */
export async function listSubjectsToPick({
  classes,
  content: { answers, duolingo },
  db,
  now,
  place,
  school,
}: {
  classes: readonly ListClass[];
  content: ImportContent;
  db: SchoolsDb;
  now: Date;
  place: Place;
  school: SchoolFacts;
}): Promise<YearRules["subjects"]> {
  if (school.kind !== "solo" || duolingo || answers.teaches) {
    return [];
  }

  const rules = await readCurrentRules({ db, now, school });

  if (!rules) {
    return [];
  }

  const here = await db.query.schoolClasses.findMany({
    columns: { gradeKeys: true, name: true },
    where: { year: { state: { ne: "closed" } } },
  });

  const toKey = makeClassKey({ duolingo, grades: listGradeNames(place.stages) });
  const known = new Set(here.map((one) => toKey(one)));
  const made = classes.filter(({ key }) => !known.has(key));
  const gradeKeys = made.flatMap((one) => one.gradeKeys);
  const offered = new Set(listFirstSubjects({ gradeKeys, rules }));

  return rules.subjects.filter(({ key }) => offered.has(key));
}
