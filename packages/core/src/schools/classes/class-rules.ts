import "server-only";
import { foundRow } from "@zoonk/db";
import { type SchoolsDb } from "../access/in-schools";
import { type YearRules, yearRulesSchema } from "../places/year-schema";

/** The grades of a class, and the year it's in with its rules. */
export async function readClassRules(
  db: SchoolsDb,
  classId: string,
): Promise<{ gradeKeys: string[]; rules: YearRules; yearId: string }> {
  const { gradeKeys, year, yearId } = foundRow(
    await db.query.schoolClasses.findFirst({
      columns: { gradeKeys: true, yearId: true },
      where: { id: classId },
      with: { year: { columns: { rules: true } } },
    }),
  );

  return { gradeKeys, rules: yearRulesSchema.parse(year.rules), yearId };
}
