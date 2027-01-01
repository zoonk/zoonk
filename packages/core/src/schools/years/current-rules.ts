import "server-only";
import { getIsoDay } from "@zoonk/utils/calendar-day";
import { type SchoolsDb } from "../access/in-schools";
import { getSchoolDay } from "../access/school-day";
import { type SchoolFacts } from "../access/school-facts";
import { type YearRules, yearRulesSchema } from "../places/year-schema";
import { pickCurrentYear } from "./current-year";
import { findYearFor } from "./first-year";

type Asked = { db: SchoolsDb; now: Date; school: SchoolFacts };

/** The rules of the year a school is in. Null before its first, and for a town, which has none. */
export async function readYearRules({ db, now, school }: Asked): Promise<YearRules | null> {
  const years = await db.query.schoolYears.findMany({ where: { state: { ne: "closed" } } });
  const day = getSchoolDay({ now, timeZone: school.timeZone });
  const current = pickCurrentYear({ day, years });

  return current && yearRulesSchema.parse(current.rules);
}

/** Those, or its place's for the year it would open. */
export async function readCurrentRules(asked: Asked): Promise<YearRules | null> {
  const { now, school } = asked;
  const day = getIsoDay({ now, timeZone: school.timeZone });

  return (await readYearRules(asked)) ?? findYearFor({ day, ...school });
}
