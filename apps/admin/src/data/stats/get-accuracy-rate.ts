import "server-only";
import { cacheAdminData } from "@/data/_utils/admin-data-cache";
import {
  type AnswerSumsRow,
  getAnswerAccuracy,
  getAnswersSql,
} from "@/data/stats/_utils/answer-accuracy";
import { getZonedRange } from "@/lib/zoned-range";
import { prisma } from "@zoonk/db";

export const getAccuracyRate = cacheAdminData(async (start: Date, end: Date, timeZone: string) => {
  const range = getZonedRange({ end, start, timeZone });

  const [sums] = await prisma.$queryRaw<[AnswerSumsRow]>`
    SELECT SUM(answers.correct) AS correct, SUM(answers.incorrect) AS incorrect
    FROM (${getAnswersSql(range)}) answers
  `;

  return getAnswerAccuracy(sums);
});
