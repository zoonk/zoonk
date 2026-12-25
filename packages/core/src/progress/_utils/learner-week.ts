import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { addDays } from "@zoonk/utils/calendar-day";
import { DAYS_PER_WEEK } from "@zoonk/utils/date";
import { cacheTag } from "next/cache";
import { type z } from "zod";
import { getUserProgressCacheTag } from "../../cache/tags";
import { fromIsoDate, getStartOfWeek, toIsoDate } from "../../plans/path/plan-date";
import { type weekSchema } from "../../view-models/today/today-contract";
import { loadStudiedDays } from "./studied-days";

type LearnerWeek = z.infer<typeof weekSchema>;

/**
 * The week that holds `today` as studied in one goal, read fresh for writes. An activity that
 * belongs to no goal has the learner's whole week.
 */
export async function loadLearnerWeek({
  client,
  goalId,
  today,
  userId,
}: {
  client?: Pick<TransactionClient, "learningEvent">;
  goalId: string | null;
  today: Date;
  userId: string;
}): Promise<LearnerWeek> {
  const from = getStartOfWeek(today);
  const studied = await loadStudiedDays({ client, from, goalId, until: addDays(today, 1), userId });

  const days = Array.from({ length: DAYS_PER_WEEK }, (_, index) => {
    const date = addDays(from, index);
    const day = studied.find((row) => row.date.getTime() === date.getTime());
    return { date: toIsoDate(date), seconds: day?.seconds ?? 0, studied: day !== undefined };
  });

  return { days, daysStudied: studied.length, today: toIsoDate(today) };
}

/**
 * The GET read of `loadLearnerWeek`, after the goal is authorized; `today` is the learner's local
 * ISO date.
 */
export async function readLearnerWeek(
  userId: string,
  goalId: string,
  isoDate: string,
): Promise<LearnerWeek> {
  "use cache: private";

  cacheTag(getUserProgressCacheTag(userId));
  return loadLearnerWeek({ goalId, today: fromIsoDate(isoDate), userId });
}
