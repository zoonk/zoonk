import "server-only";
import { type Goal, and, or, prisma } from "@zoonk/db";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { getExamCalendar, toStageDates } from "../../exams/_utils/exam-calendar";
import { getExamStage } from "../../exams/final-stretch/final-stretch-rules";
import { findActiveGoalId } from "../../goals/_utils/goal-view";
import { getAnswerTimeZone } from "../../learner/_utils/owned-goal";
import { loadLearnerBlueprint } from "../../library/exams/words/learner-exam";
import { LEARNING_DAY_WHERE } from "../../progress/progress-metrics";
import { loadGoalNext } from "../../stops/_utils/goal-agenda";
import { type GoalNext } from "../../stops/goal-next-contract";
import { type GoalWithNext } from "../reminder-message";

const RECENT_STUDY_MS = 1_800_000;

function toGoalWithNext({ goal, next }: { goal: Goal; next: GoalNext | null }): GoalWithNext[] {
  if (next?.status !== "study") {
    return [];
  }

  const stops = [next.mistakes, ...next.block.stops, next.review];
  const stop = stops.find((shown) => shown?.key === next.nextKey);

  if (!stop) {
    return [];
  }

  const { kind, status, title } = stop;

  return [
    {
      daysToExam: next.exam?.daysLeft ?? null,
      goalId: goal.id,
      goalTitle: goal.displayName,
      next: { kind, title },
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
    prisma.orm.public.Goal.where((row) =>
      and(or(row.kind.eq("exam"), row.plan.some()), row.status.eq("active"), row.userId.eq(userId)),
    )
      .orderBy((row) => row.createdAt.asc())
      .include("plan", (plan) => plan.select("id"))
      .all(),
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
    prisma.orm.public.DailyProgress.where(LEARNING_DAY_WHERE)
      .where((row) => and(row.date.gte(localDate), row.userId.eq(userId)))
      .select("id")
      .first(),
    prisma.orm.public.Attempt.where((row) => and(row.answeredAt.gte(since), row.userId.eq(userId)))
      .select("id")
      .first(),
    prisma.orm.public.StudySessionBlock.where((row) =>
      and(
        or(row.startedAt.gte(since), row.completedAt.gte(since)),
        row.session.some((session) => session.userId.eq(userId)),
      ),
    )
      .select("id")
      .first(),
  ]);

  if (studied) {
    return "skipped";
  }

  return answer || block ? "deferred" : null;
}
