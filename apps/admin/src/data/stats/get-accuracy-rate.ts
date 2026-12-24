import "server-only";
import { getAnswerAccuracy, getAnswersSql } from "@/data/stats/_utils/answer-accuracy";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { getZonedRange } from "@/lib/zoned-range";
import { queryRows, sql } from "@zoonk/db";

export async function getAccuracyRate(start: Date, end: Date, timeZone: string) {
  "use cache: private";
  await requireAdminRouteAccess();

  const range = getZonedRange({ end, start, timeZone });

  const [sums] = await queryRows(
    sql`
    SELECT SUM(answers.correct) AS correct, SUM(answers.incorrect) AS incorrect
    FROM (${getAnswersSql(range)}) answers
  `,
    {
      correct: { codecId: "pg/int8@1", nullable: true },
      incorrect: { codecId: "pg/int8@1", nullable: true },
    },
  );

  return sums ? getAnswerAccuracy(sums) : null;
}
