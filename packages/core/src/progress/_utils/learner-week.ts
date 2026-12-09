import "server-only";
import { type DailyProgress, type TransactionClient, prisma } from "@zoonk/db";
import { DAYS_PER_WEEK } from "@zoonk/utils/date";
import { cacheTag } from "next/cache";
import { type z } from "zod";
import { getUserProgressCacheTag } from "../../cache/tags";
import { addDays, fromIsoDate, getStartOfWeek, toIsoDate } from "../../plans/planner/plan-calendar";
import { type weekSchema } from "../../view-models/today/today-contract";
import { isLearningDay } from "../progress-metrics";

type LearnerWeek = z.infer<typeof weekSchema>;

/** The week that holds `today`, in any goal, read fresh for writes. */
export async function loadLearnerWeek({
  client = prisma,
  today,
  userId,
}: {
  client?: Pick<TransactionClient, "dailyProgress">;
  today: Date;
  userId: string;
}): Promise<LearnerWeek> {
  const weekStart = getStartOfWeek(today);

  const rows = await client.dailyProgress.findMany({
    where: { date: { gte: weekStart, lte: today }, userId },
  });

  return toLearnerWeek({ rows, today, weekStart });
}

function toLearnerWeek({
  rows,
  today,
  weekStart,
}: {
  rows: readonly DailyProgress[];
  today: Date;
  weekStart: Date;
}): LearnerWeek {
  const days = Array.from({ length: DAYS_PER_WEEK }, (_, index) => {
    const date = addDays(weekStart, index);
    const row = rows.find((day) => day.date.getTime() === date.getTime());

    return {
      date: toIsoDate(date),
      seconds: row?.timeSpentSeconds ?? 0,
      studied: row ? isLearningDay(row) : false,
    };
  });

  return { days, daysStudied: days.filter((day) => day.studied).length, today: toIsoDate(today) };
}

/** The GET read of `loadLearnerWeek`, after the learner is authorized; `today` is their local ISO date. */
export async function readLearnerWeek(userId: string, today: string): Promise<LearnerWeek> {
  "use cache: private";

  cacheTag(getUserProgressCacheTag(userId));

  return loadLearnerWeek({ today: fromIsoDate(today), userId });
}
