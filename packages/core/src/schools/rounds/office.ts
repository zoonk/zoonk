import "server-only";
import { getIsoDay } from "@zoonk/utils/calendar-day";
import { type SchoolsDb } from "../access/in-schools";
import { getSchoolDay } from "../access/school-day";
import { type SchoolFacts } from "../access/school-facts";
import { findCurriculum } from "../places/curricula-for";
import { type YearRules, yearRulesSchema } from "../places/year-schema";
import { pickCurrentYear } from "../years/current-year";
import { findYearFor } from "../years/first-year";
import { followPlaceCurricula } from "../years/place-curricula";

/** The grades and subjects an office picks from: its school's own year, or its place's for a town, which has none. */
export async function readOfficeRules({
  db,
  now,
  school,
}: {
  db: SchoolsDb;
  now: Date;
  school: SchoolFacts;
}): Promise<YearRules | null> {
  const { timeZone } = school;
  const years = await db.query.schoolYears.findMany({ where: { state: "open" } });
  const current = pickCurrentYear({ day: getSchoolDay({ now, timeZone }), years });

  if (current) {
    return yearRulesSchema.parse(current.rules);
  }

  const rules = findYearFor({ day: getIsoDay({ now, timeZone }), ...school });
  return rules && followPlaceCurricula(db, rules);
}

/** How old a grade is, which every question it's asked must suit. Null when its place doesn't say. */
export function findGradeAge(rules: YearRules, gradeKey: string): number | null {
  const grades = rules.stages.flatMap((stage) => stage.grades);
  return grades.find(({ key }) => key === gradeKey)?.age ?? null;
}

/** The official list a grade follows in a subject, whose items say what it can be asked. */
export function findGradeCurriculum({
  gradeKey,
  rules,
  subjectKey,
}: {
  gradeKey: string;
  rules: YearRules;
  subjectKey: string;
}): string | null {
  return findCurriculum({ day: rules.starts, grade: gradeKey, place: rules, subject: subjectKey });
}
