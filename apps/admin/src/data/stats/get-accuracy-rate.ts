import "server-only";
import {
  type AnswerSumsRow,
  getAnswerAccuracy,
  getAnswersSql,
} from "@/data/stats/_utils/answer-accuracy";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { getZonedRange } from "@/lib/zoned-range";
import { prisma } from "@zoonk/db";

export async function getAccuracyRate(start: Date, end: Date, timeZone: string) {
  "use cache: private";
  await requireAdminRouteAccess();

  const range = getZonedRange({ end, start, timeZone });

  const [sums] = await prisma.$queryRaw<[AnswerSumsRow]>`
    SELECT SUM(answers.correct) AS correct, SUM(answers.incorrect) AS incorrect
    FROM (${getAnswersSql(range)}) answers
  `;

  return getAnswerAccuracy(sums);
}
