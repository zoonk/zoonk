import "server-only";
import { type Goal, prisma } from "@zoonk/db";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { getExamCalendar, toStageDates } from "../../exams/_utils/exam-calendar";
import { getExamStage } from "../../exams/final-stretch/final-stretch-rules";
import { findActiveGoalId } from "../../goals/_utils/goal-view";
import { getAnswerTimeZone } from "../../learner/_utils/owned-goal";
import { loadLearnerBlueprint } from "../../library/exams/words/learner-exam";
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

async function isExamTodayOrTomorrow({ goal, now }: { goal: Goal; now: Date }) {
  const blueprint = goal.examBlueprintId
    ? await loadLearnerBlueprint({ examBlueprintId: goal.examBlueprintId, language: goal.language })
    : null;

  const stage = getExamStage({
    examDays: toStageDates(getExamCalendar({ blueprint, goal })),
    today: getDateInTimeZone({ date: now, timeZone: getAnswerTimeZone({ goal }) }),
  });

  return stage === "dayBefore" || stage === "examDay";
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
      include: { plan: { select: { id: true } } },
      orderBy: { createdAt: "asc" },
      where: { OR: [{ kind: "exam" }, { plan: { isNot: null } }], status: "active", userId },
    }),
    findActiveGoalId(userId),
  ]);

  const examDays = await Promise.all(
    goals.filter(({ kind }) => kind === "exam").map((goal) => isExamTodayOrTomorrow({ goal, now })),
  );

  if (examDays.includes(true)) {
    return [];
  }

  const found = await Promise.all(
    goals
      .filter(({ plan }) => plan !== null)
      .map(async (goal) => toGoalWithNext({ goal, next: await loadGoalNext({ goal, now }) })),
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
