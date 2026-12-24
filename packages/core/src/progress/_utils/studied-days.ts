import "server-only";
import { type TransactionClient, prisma } from "@zoonk/db";

/** A learner-local day something was finished on, and what those activities add up to. */
export type StudiedDay = { date: Date; questions: number; seconds: number };

/** Every activity counts for the goal it was studied in. */
export function finishedActivities({ goalId, userId }: { goalId: string | null; userId: string }) {
  return {
    ...(goalId && { goalId }),
    endedAt: { not: null },
    kind: { not: "session" as const },
    userId,
  };
}

/** The days studied in a goal, or by the learner when it's null; none for a day without a finish. */
export async function loadStudiedDays({
  client = prisma,
  from,
  goalId,
  until,
  userId,
}: {
  client?: Pick<TransactionClient, "learningEvent">;
  from: Date;
  goalId: string | null;
  /** The first day left out. */
  until: Date;
  userId: string;
}): Promise<StudiedDay[]> {
  const days = await client.learningEvent.groupBy({
    _sum: { correctAnswers: true, incorrectAnswers: true, seconds: true },
    by: ["localDate"],
    orderBy: { localDate: "asc" },
    where: { ...finishedActivities({ goalId, userId }), localDate: { gte: from, lt: until } },
  });

  return days.map(({ _sum, localDate }) => ({
    date: localDate,
    questions: (_sum.correctAnswers ?? 0) + (_sum.incorrectAnswers ?? 0),
    seconds: _sum.seconds ?? 0,
  }));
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
  const activities = await prisma.learningEvent.findMany({
    orderBy: { startedAt: "desc" },
    select: { endedAt: true, goalId: true, startedAt: true },
    where: {
      ...finishedActivities({ goalId: null, userId }),
      localDate: { gte: from, lte: until },
    },
  });

  return (moment) =>
    activities.find(({ endedAt, startedAt }) => endedAt && startedAt <= moment && moment <= endedAt)
      ?.goalId === goalId;
}
