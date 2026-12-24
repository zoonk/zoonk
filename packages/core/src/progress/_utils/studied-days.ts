import "server-only";
import { type Filter, type TransactionClient, asc, db, matching, sql, tables } from "@zoonk/db";

/** A learner-local day something was finished on, and what those activities add up to. */
export type StudiedDay = { date: Date; questions: number; seconds: number };

/** Every activity counts for the goal it was studied in. */
export function finishedActivities({ goalId, userId }: { goalId: string | null; userId: string }) {
  return {
    ...(goalId && { goalId }),
    endedAt: { isNotNull: true },
    kind: { ne: "session" as const },
    userId,
  } satisfies Filter<"learningEvents">;
}

/** The days studied in a goal, or by the learner when it's null; none for a day without a finish. */
export async function loadStudiedDays({
  client = db,
  from,
  goalId,
  until,
  userId,
}: {
  client?: TransactionClient;
  from: Date;
  goalId: string | null;
  /** The first day left out. */
  until: Date;
  userId: string;
}): Promise<StudiedDay[]> {
  const { learningEvents } = tables;

  return client
    .select({
      date: learningEvents.localDate,
      questions: sql<number>`coalesce(sum(${learningEvents.correctAnswers} + ${learningEvents.incorrectAnswers}), 0)::int`,
      seconds: sql<number>`coalesce(sum(${learningEvents.seconds}), 0)::int`,
    })
    .from(learningEvents)
    .where(
      matching.learningEvents({
        ...finishedActivities({ goalId, userId }),
        localDate: { gte: from, lt: until },
      }),
    )
    .groupBy(learningEvents.localDate)
    .orderBy(asc(learningEvents.localDate));
}

/**
 * Tells whether a moment was studied in the goal. Answers and fixed mistakes name no goal, and a
 * topic can be in several, so when they happened is what places them in one. An activity paused for
 * another holds it in its own span, so a moment belongs to the last one started.
 */
export async function loadGoalStudyTimes({
  from,
  goalId,
  until,
  userId,
}: {
  from: Date;
  goalId: string;
  /** The day after the last one, read too for an activity finished past midnight. */
  until: Date;
  userId: string;
}): Promise<(moment: Date) => boolean> {
  const activities = await db.query.learningEvents.findMany({
    columns: { endedAt: true, goalId: true, startedAt: true },
    orderBy: { startedAt: "desc" },
    where: {
      ...finishedActivities({ goalId: null, userId }),
      localDate: { gte: from, lte: until },
    },
  });

  return (moment) =>
    activities.find(({ endedAt, startedAt }) => endedAt && startedAt <= moment && moment <= endedAt)
      ?.goalId === goalId;
}
