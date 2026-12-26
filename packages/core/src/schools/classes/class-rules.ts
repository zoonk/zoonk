import "server-only";
import { foundRow } from "@zoonk/db";
import { type SchoolsDb } from "../access/in-schools";
import { type YearRules, yearRulesSchema } from "../places/year-schema";

/** The grades of a class, and the rules of the year it's in. */
export async function readClassRules(
  db: SchoolsDb,
  classId: string,
): Promise<{ gradeKeys: string[]; rules: YearRules }> {
  const { gradeKeys, year } = foundRow(
    await db.query.schoolClasses.findFirst({
      columns: { gradeKeys: true },
      where: { id: classId },
      with: { year: { columns: { rules: true } } },
    }),
  );

  return { gradeKeys, rules: yearRulesSchema.parse(year.rules) };
}
