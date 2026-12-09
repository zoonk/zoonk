import { type WeeklyChallengeResult } from "@zoonk/core/checkpoints/get-weekly-challenge";
import { type WeeklyRecapResult } from "@zoonk/core/milestones/get-weekly-recap";
import { serializeMilestone } from "@zoonk/core/sessions/completion-contract";
import { type StudySessionResult } from "@zoonk/core/sessions/get-study-session";
import { type StudySessionSummaryResult } from "@zoonk/core/sessions/get-study-session-summary";
import { type GoalTodayView } from "@zoonk/core/view-models/today/get-today";
import { type TodayViewResult } from "@zoonk/core/view-models/today/get-today-view";
import { todayViewResponseSchema } from "./openapi/schemas/today";

const LOGICAL_DATE_LENGTH = 10;

/** Learner-local dates are stored as UTC-midnight labels; the API sends them as `YYYY-MM-DD`. */
function toLogicalDate(date: Date): string {
  return date.toISOString().slice(0, LOGICAL_DATE_LENGTH);
}

function toOptionalLogicalDate(date: Date | null): string | null {
  return date ? toLogicalDate(date) : null;
}

type StudySessionView = Extract<StudySessionResult, { status: "ready" }>["session"];

export function serializeStudySession(session: StudySessionView | TodayView["session"]) {
  return {
    ...session,
    localDate: toLogicalDate(session.localDate),
    week: {
      ...session.week,
      days: session.week.days.map((day) => ({ ...day, date: toLogicalDate(day.date) })),
      nextStudyDate: toOptionalLogicalDate(session.week.nextStudyDate),
    },
  };
}

type TodayView = Extract<TodayViewResult, { status: "ready" }>["today"];

function serializeAllowance(allowance: TodayView["allowance"]) {
  return allowance
    ? {
        ...allowance,
        items: allowance.items.map((item) => ({
          ...item,
          availableAt: item.availableAt?.toISOString() ?? null,
        })),
        resets: { day: allowance.resets.day.toISOString() },
      }
    : null;
}

export function serializePathToday(today: GoalTodayView) {
  return todayViewResponseSchema.parse({
    ...today,
    allowance: serializeAllowance(today.allowance),
    insight: today.insight
      ? { ...today.insight, createdAt: today.insight.createdAt.toISOString() }
      : null,
  });
}

export function mergeTodayProgress({
  legacy,
  path,
}: {
  legacy: TodayViewResult;
  path: GoalTodayView["progress"];
}) {
  const progress = legacy.status === "ready" ? legacy.today.progress : null;

  if (progress?.measure === "lessons" && path?.measure === "lessons") {
    return { ...progress, ...path, lessons: { ...progress.lessons, ...path.lessons } };
  }

  return progress && progress.measure === path?.measure ? { ...progress, ...path } : path;
}

export function serializeToday(today: TodayView) {
  return {
    ...today,
    ...(today.allowance && { allowance: serializeAllowance(today.allowance) }),
    goal: { ...today.goal, targetDate: toOptionalLogicalDate(today.goal.targetDate) },
    session: serializeStudySession(today.session),
    shortPlan: today.shortPlan
      ? { ...today.shortPlan, mockDate: toOptionalLogicalDate(today.shortPlan.mockDate) }
      : null,
    weeklyActivities: today.weeklyActivities?.map((card) => ({
      ...card,
      date: toOptionalLogicalDate(card.date),
    })),
    weeklyChallenge: today.weeklyChallenge
      ? { ...today.weeklyChallenge, date: toOptionalLogicalDate(today.weeklyChallenge.date) }
      : null,
  };
}

type StudySessionSummary = Extract<StudySessionSummaryResult, { status: "ready" }>["summary"];

export function serializeStudySessionSummary(summary: StudySessionSummary) {
  return {
    ...summary,
    capsulesSealed: summary.capsulesSealed.map((capsule) => ({
      ...capsule,
      opensOn: toOptionalLogicalDate(capsule.opensOn),
    })),
    ceremony: summary.ceremony ? serializeMilestone(summary.ceremony) : null,
    comesBack: summary.comesBack.map((day) => ({ ...day, date: toLogicalDate(day.date) })),
    week: { days: summary.week.days.map((day) => ({ ...day, date: toLogicalDate(day.date) })) },
  };
}

type WeeklyChallenge = Extract<WeeklyChallengeResult, { status: "ready" }>["challenge"];

export function serializeWeeklyChallenge(challenge: WeeklyChallenge) {
  return {
    challenge: challenge ? { ...challenge, date: toOptionalLogicalDate(challenge.date) } : null,
  };
}

type WeeklyRecap = Extract<WeeklyRecapResult, { status: "ready" }>["recap"];

function serializeWeekNumbers(week: WeeklyRecap["week"]) {
  return { ...week, daysStudied: week.daysStudied.map((date) => toLogicalDate(date)) };
}

export function serializeWeeklyRecap(
  recap: Omit<WeeklyRecap, "days"> & {
    days: Pick<WeeklyRecap["days"][number], "date" | "studied">[];
  },
) {
  return {
    ...recap,
    badges: recap.badges.map((badge) => serializeMilestone(badge)),
    days: recap.days.map((day) => ({ ...day, date: toLogicalDate(day.date) })),
    lastWeek: serializeWeekNumbers(recap.lastWeek),
    turnaround: recap.turnaround
      ? {
          ...recap.turnaround,
          points: recap.turnaround.points.map((point) => ({
            ...point,
            date: toLogicalDate(point.date),
          })),
          rememberedOn: recap.turnaround.rememberedOn.map((date) => toLogicalDate(date)),
        }
      : null,
    week: serializeWeekNumbers(recap.week),
    weekEnd: toLogicalDate(recap.weekEnd),
    weekStart: toLogicalDate(recap.weekStart),
  };
}
