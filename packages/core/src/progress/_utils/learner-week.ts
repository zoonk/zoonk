import "server-only";
import { type DailyProgress, type TransactionClient, and, prisma, queryRows, sql } from "@zoonk/db";
import { DAYS_PER_WEEK } from "@zoonk/utils/date";
import { cacheTag } from "next/cache";
import { type z } from "zod";
import { getUserProgressCacheTag } from "../../cache/tags";
import { findCountedGoals } from "../../lesson-player/_utils/lesson-runs";
import { addDays, fromIsoDate, getStartOfWeek, toIsoDate } from "../../plans/path/plan-date";
import { type weekSchema } from "../../view-models/today/today-contract";
import { isLearningDay } from "../progress-metrics";

type LearnerWeek = z.infer<typeof weekSchema>;

type WeekDay = Pick<DailyProgress, "date" | "lessonsCompleted" | "timeSpentSeconds">;

/** A week's days as the learner's goals with one company made them. */
async function loadCompanyDays({
  organizationId,
  today,
  userId,
  weekStart,
}: {
  organizationId: string;
  today: Date;
  userId: string;
  weekStart: Date;
}): Promise<WeekDay[]> {
  const goalIds = await findCountedGoals(prisma, { organizationId, userId });

  return queryRows(
    sql`
    SELECT event.local_date AS date, count(event.ended_at)::int AS "lessonsCompleted",
      coalesce(sum(event.seconds), 0)::int AS "timeSpentSeconds"
    FROM learning_events event
    WHERE event.user_id = ${userId}::uuid AND event.goal_id = ANY(${goalIds ?? []}::uuid[])
      AND event.kind <> 'session'
      AND event.local_date BETWEEN ${toIsoDate(weekStart)}::date AND ${toIsoDate(today)}::date
    GROUP BY event.local_date
  `,
    { date: "zoonk/day@1", lessonsCompleted: "pg/int4@1", timeSpentSeconds: "pg/int4@1" },
  );
}

/** The week that holds `today`, in any goal, read fresh for writes. */
export async function loadLearnerWeek({
  client = prisma,
  today,
  userId,
}: {
  client?: TransactionClient;
  today: Date;
  userId: string;
}): Promise<LearnerWeek> {
  const weekStart = getStartOfWeek(today);

  const rows = await client.orm.public.DailyProgress.where((row) =>
    and(row.date.gte(weekStart), row.date.lte(today), row.userId.eq(userId)),
  ).all();

  return toLearnerWeek({ rows, today, weekStart });
}

function toLearnerWeek({
  rows,
  today,
  weekStart,
}: {
  rows: readonly WeekDay[];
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

/**
 * The GET read of `loadLearnerWeek`, after the learner is authorized; `today` is their local ISO
 * date. On a company's site, only the days studied with that company.
 */
export async function readLearnerWeek(
  userId: string,
  isoDate: string,
  organizationId?: string,
): Promise<LearnerWeek> {
  "use cache: private";

  cacheTag(getUserProgressCacheTag(userId));
  const today = fromIsoDate(isoDate);

  if (!organizationId) {
    return loadLearnerWeek({ today, userId });
  }

  const weekStart = getStartOfWeek(today);
  const rows = await loadCompanyDays({ organizationId, today, userId, weekStart });
  return toLearnerWeek({ rows, today, weekStart });
}
