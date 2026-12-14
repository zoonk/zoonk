import "server-only";
import {
  type DailyProgress,
  type Goal,
  type MasteryState,
  type Milestone,
  prisma,
} from "@zoonk/db";
import { DAYS_PER_WEEK, MS_PER_DAY, MS_PER_WEEK, parseLocalDate } from "@zoonk/utils/date";
import { getDateInTimeZone, getStartOfLocalDay } from "@zoonk/utils/time-zone";
import { getStudyTimeZone } from "../learner/_utils/goal-time-zone";
import { getLocalDateInstants } from "../learner/_utils/local-time";
import { findOwnedGoal } from "../learner/_utils/owned-goal";
import { getRequestInstant } from "../learner/facts/request-instant";
import { readPathItems } from "../plans/path/path-items";
import { addDays, getStartOfWeek } from "../plans/path/plan-date";
import { LEARN_KINDS } from "../plans/path/plan-item-rules";
import { LEARNING_DAY_WHERE, isLearningDay } from "../progress/progress-metrics";
import { toStudiedMinutes } from "../progress/studied-minutes";
import { getSession } from "../users/get-session";
import { type BuddyDiet, loadBuddyDiet } from "./_utils/buddy-diet";
import { countChallengeWinsBefore } from "./_utils/challenge-wins";
import { loadPhasesFinished } from "./_utils/recap-goal";
import { type WeeklyRecapInput } from "./contract";
import {
  type Turnaround,
  type WeekNumbers,
  compareWeeks,
  findBiggestTurnaround,
  summarizeWeek,
} from "./weekly-recap";

const SUNDAY_OFFSET = 6;

type TurnaroundReason = "gold" | "practice" | "solid";

type WeeklyRecapDay = { date: Date; studied: boolean; isToday: boolean; minutes: number };

type WeeklyRecap = {
  badges: Milestone[];
  /** Every challenge won by the week's end: the trophy's tier the week's row draws. */
  challengeWins: number;
  days: WeeklyRecapDay[];
  comparison: ReturnType<typeof compareWeeks>;
  lastWeek: WeekNumbers;
  nextFocus: { title: string } | null;
  buddyAte: BuddyDiet;
  phasesFinished: { name: string; phase: number }[];
  /** The recap is ready on Sunday; before that the week is still being written. */
  ready: boolean;
  turnaround: (Turnaround & { name: string; reason: TurnaroundReason; state: MasteryState }) | null;
  week: WeekNumbers;
  weekEnd: Date;
  weekStart: Date;
};

export type WeeklyRecapResult =
  | { recap: WeeklyRecap; status: "ready" }
  | { status: "notFound" }
  | { status: "unauthorized" };

function getReason(state: MasteryState): TurnaroundReason {
  if (state === "mastered") {
    return "gold";
  }

  return state === "solid" ? "solid" : "practice";
}

async function loadTurnaround({ userId, weekStart }: { userId: string; weekStart: Date }) {
  const weekDates = { gte: weekStart, lt: new Date(weekStart.getTime() + MS_PER_WEEK) };

  const answers = await prisma.attempt.findMany({
    select: { answeredAt: true, isCorrect: true, localDate: true, skillId: true },
    where: {
      answeredAt: getLocalDateInstants({ from: weekDates.gte, until: weekDates.lt }),
      localDate: weekDates,
      skillId: { not: null },
      userId,
    },
  });

  const turnaround = findBiggestTurnaround({
    answers: answers.flatMap((answer) =>
      answer.skillId ? [{ ...answer, skillId: answer.skillId }] : [],
    ),
    weekStart,
  });

  if (!turnaround) {
    return null;
  }

  const [skill, memory] = await Promise.all([
    prisma.skill.findUnique({ select: { name: true }, where: { id: turnaround.skillId } }),
    prisma.learnerSkill.findUnique({
      select: { state: true },
      where: { userSkill: { skillId: turnaround.skillId, userId } },
    }),
  ]);

  const state = memory?.state ?? "learning";
  return { ...turnaround, name: skill?.name ?? "", reason: getReason(state), state };
}

function toRecapDays({
  days,
  today,
  weekStart,
}: {
  days: readonly DailyProgress[];
  today: Date;
  weekStart: Date;
}): WeeklyRecapDay[] {
  return Array.from({ length: DAYS_PER_WEEK }, (_, index) => {
    const date = addDays(weekStart, index);
    const day = days.find((row) => row.date.getTime() === date.getTime());
    const studied = day ? isLearningDay(day) : false;

    return {
      date,
      isToday: date.getTime() === today.getTime(),
      minutes: toStudiedMinutes(day?.timeSpentSeconds ?? 0),
      studied,
    };
  });
}

async function loadWeeks({
  today,
  userId,
  weekStart,
}: {
  today: Date;
  userId: string;
  weekStart: Date;
}) {
  const lastWeekStart = new Date(weekStart.getTime() - MS_PER_WEEK);

  const days = await prisma.dailyProgress.findMany({
    where: {
      date: { gte: lastWeekStart, lt: new Date(weekStart.getTime() + MS_PER_WEEK) },
      userId,
    },
  });

  const week = summarizeWeek({ days, weekStart });
  const lastWeek = summarizeWeek({ days, weekStart: lastWeekStart });

  return {
    comparison: compareWeeks({ current: week, previous: lastWeek }),
    days: toRecapDays({ days, today, weekStart }),
    lastWeek,
    week,
  };
}

async function loadNextFocus(goal: Goal | null): Promise<{ title: string } | null> {
  const items = goal && (await readPathItems(goal.userId, goal.id));
  const next = items?.find((item) => item.status === "todo" && LEARN_KINDS.has(item.kind));

  const lesson = next?.lessonId
    ? await prisma.lesson.findUnique({ select: { title: true }, where: { id: next.lessonId } })
    : null;

  return next ? { title: lesson?.title ?? next.title } : null;
}

/** Before Sunday, default to last week; new learners use their first week, marked not ready until Sunday. */
async function getDefaultWeekStart({
  today,
  userId,
}: {
  today: Date;
  userId: string;
}): Promise<Date> {
  const currentWeekStart = getStartOfWeek(today);
  const isSunday = today.getTime() >= currentWeekStart.getTime() + SUNDAY_OFFSET * MS_PER_DAY;

  if (isSunday) {
    return currentWeekStart;
  }

  const studiedBefore = await prisma.dailyProgress.findFirst({
    select: { id: true },
    where: { ...LEARNING_DAY_WHERE, date: { lt: currentWeekStart }, userId },
  });

  return studiedBefore ? new Date(currentWeekStart.getTime() - MS_PER_WEEK) : currentWeekStart;
}

/** Defaults to the last finished week; a prefetched recap retains the day it was read. */
export async function getWeeklyRecap(input: WeeklyRecapInput): Promise<WeeklyRecapResult> {
  "use cache: private";

  const session = await getSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  const owned = input.goalId ? await findOwnedGoal(input.goalId) : null;

  if (owned && owned.status !== "ready") {
    return owned;
  }

  const userId = session.user.id;
  const goal = owned?.status === "ready" ? owned.goal : null;
  const now = await getRequestInstant();
  const timeZone = await getStudyTimeZone({ goal, now, timeZone: input.timeZone });
  const today = getDateInTimeZone({ date: now, timeZone });

  const weekStart = input.weekStart
    ? getStartOfWeek(parseLocalDate(input.weekStart))
    : await getDefaultWeekStart({ today, userId });

  const weekEnd = new Date(weekStart.getTime() + SUNDAY_OFFSET * MS_PER_DAY);
  const from = getStartOfLocalDay({ localDate: weekStart, timeZone });
  const to = getStartOfLocalDay({ localDate: new Date(weekEnd.getTime() + MS_PER_DAY), timeZone });

  const [weeks, turnaround, badges, challengeWins, buddyAte, phasesFinished, nextFocus] =
    await Promise.all([
      loadWeeks({ today, userId, weekStart }),
      loadTurnaround({ userId, weekStart }),
      prisma.milestone.findMany({
        orderBy: { earnedAt: "asc" },
        where: { earnedAt: { gte: from, lt: to }, kind: "badge", userId },
      }),
      countChallengeWinsBefore(userId, to),
      loadBuddyDiet({ from, to, userId }),
      goal ? loadPhasesFinished({ from, goalId: goal.id, to }) : [],
      loadNextFocus(goal),
    ]);

  return {
    recap: {
      ...weeks,
      badges,
      buddyAte,
      challengeWins,
      nextFocus,
      phasesFinished,
      ready: today.getTime() >= weekEnd.getTime(),
      turnaround,
      weekEnd,
      weekStart,
    },
    status: "ready",
  };
}

export async function getStudiedWeeklyRecap(input: WeeklyRecapInput) {
  const result = await getWeeklyRecap(input);

  if (result.status !== "ready") {
    return result;
  }

  const { days, ...recap } = result.recap;

  return {
    recap: { ...recap, days: days.map(({ date, studied }) => ({ date, studied })) },
    status: result.status,
  };
}
