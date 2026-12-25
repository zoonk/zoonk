import "server-only";
import {
  type AnswerSumsRow,
  getAnswerAccuracy,
  getAnswersSql,
} from "@/data/stats/_utils/answer-accuracy";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { getZonedRange } from "@/lib/zoned-range";
import { db, foundRow, sql } from "@zoonk/db";

export async function getAccuracyRate(start: Date, end: Date, timeZone: string) {
  "use cache: private";
  await requireAdminRouteAccess();

  const range = getZonedRange({ end, start, timeZone });

  const { rows } = await db.execute<AnswerSumsRow>(sql`
    SELECT SUM(answers.correct) AS correct, SUM(answers.incorrect) AS incorrect
    FROM (${getAnswersSql(range)}) answers
  `);

  return getAnswerAccuracy(foundRow(rows));
}
