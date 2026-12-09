import "server-only";
import { type Goal, prisma } from "@zoonk/db";
import { findActiveGoalId } from "../../goals/_utils/goal-view";
import { LEARNING_DAY_WHERE } from "../../progress/progress-metrics";
import { loadGoalNext } from "../../sets/_utils/load-goal-next";
import { type GoalNext } from "../../sets/set-contract";
import { type GoalWithNext } from "../reminder-message";

const RECENT_STUDY_MS = 1_800_000;

function toGoalWithNext({ goal, next }: { goal: Goal; next: GoalNext | null }): GoalWithNext[] {
  if (next?.status !== "set") {
    return [];
  }

  const stops = [...next.set.stops, ...(next.review ? [next.review] : [])];
  const stop = stops.find(({ key }) => key === next.nextKey);

  if (!stop) {
    return [];
  }

  const { kind, minutes, status, title } = stop;

  return [
    {
      daysToExam: next.exam?.daysLeft ?? null,
      goalId: goal.id,
      goalTitle: goal.displayName,
      next: { kind, minutes, title },
      started: status === "active",
    },
  ];
}

/** The learner's active goals with something to start or go on with, the one the app has open first. */
export async function findGoalsWithNext({
  now,
  userId,
}: {
  now: Date;
  userId: string;
}): Promise<GoalWithNext[]> {
  const [goals, activeGoalId] = await Promise.all([
    prisma.goal.findMany({
      orderBy: { createdAt: "asc" },
      where: { plan: { isNot: null }, status: "active", userId },
    }),
    findActiveGoalId(userId),
  ]);

  const found = await Promise.all(
    goals.map(async (goal) => toGoalWithNext({ goal, next: await loadGoalNext({ goal, now }) })),
  );

  return found
    .flat()
    .toSorted(
      (first, second) =>
        Number(second.goalId === activeGoalId) - Number(first.goalId === activeGoalId),
    );
}

/** A studied day gets no reminder; one the learner may be starting right now waits. */
export async function getStudyReminderHold({
  localDate,
  now,
  userId,
}: {
  localDate: Date;
  now: Date;
  userId: string;
}): Promise<"deferred" | "skipped" | null> {
  const since = new Date(now.getTime() - RECENT_STUDY_MS);

  const [studied, answer, block] = await Promise.all([
    prisma.dailyProgress.findFirst({
      select: { id: true },
      where: { ...LEARNING_DAY_WHERE, date: { gte: localDate }, userId },
    }),
    prisma.attempt.findFirst({
      select: { id: true },
      where: { answeredAt: { gte: since }, userId },
    }),
    prisma.studySessionBlock.findFirst({
      select: { id: true },
      where: {
        OR: [{ startedAt: { gte: since } }, { completedAt: { gte: since } }],
        session: { userId },
      },
    }),
  ]);

  if (studied) {
    return "skipped";
  }

  return answer || block ? "deferred" : null;
}
