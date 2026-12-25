import "server-only";
import { type Goal, type MasteryState, type Milestone, db } from "@zoonk/db";
import { addDays } from "@zoonk/utils/calendar-day";
import { DAYS_PER_WEEK, MS_PER_DAY, MS_PER_WEEK, parseLocalDate } from "@zoonk/utils/date";
import { getDateInTimeZone, getStartOfLocalDay } from "@zoonk/utils/time-zone";
import { getStudyTimeZone } from "../learner/_utils/goal-time-zone";
import { getLocalDateInstants } from "../learner/_utils/local-time";
import { findOwnedGoal } from "../learner/_utils/owned-goal";
import { getRequestInstant } from "../learner/facts/request-instant";
import { readSavedPlan } from "../learner/facts/saved-plan";
import { readPathItems } from "../plans/path/path-items";
import { getStartOfWeek } from "../plans/path/plan-date";
import { LEARN_KINDS } from "../plans/path/plan-item-rules";
import {
  type StudiedDay,
  finishedActivities,
  loadGoalStudyTimes,
  loadStudiedDays,
} from "../progress/_utils/studied-days";
import { toStudiedMinutes } from "../progress/studied-minutes";
import { getSession } from "../users/get-session";
import { type BuddyDiet, loadBuddyDiet } from "./_utils/buddy-diet";
import { countChallengeWinsBefore } from "./_utils/challenge-wins";
import { loadStagesCompleted } from "./_utils/recap-goal";
import { type WeeklyRecapInput } from "./contract";
import { getTrapHunterBadge } from "./milestone-rules";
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
  /** Every challenge won by the week's end, in any goal: the trophy's tier the week's row draws. */
  challengeWins: number;
  days: WeeklyRecapDay[];
  comparison: ReturnType<typeof compareWeeks>;
  lastWeek: WeekNumbers;
  nextFocus: { title: string } | null;
  buddyAte: BuddyDiet;
  stagesCompleted: number[];
  /** The recap is ready on Sunday; before that the week is still being written. */
  ready: boolean;
  turnaround: (Turnaround & { name: string; reason: TurnaroundReason; state: MasteryState }) | null;
  week: WeekNumbers;
  weekEnd: Date;
  weekStart: Date;
};

type WeeklyRecapResult =
  | { recap: WeeklyRecap; status: "ready" }
  | { status: "notFound" }
  | { status: "unauthorized" };

function getReason(state: MasteryState): TurnaroundReason {
  if (state === "mastered") {
    return "gold";
  }

  return state === "solid" ? "solid" : "practice";
}

/** What was studied in the goal that week; a win names the fight of the plan it was in. */
async function loadScope({ goal, weekStart }: { goal: Goal; weekStart: Date }) {
  const { id: goalId, userId } = goal;
  const until = new Date(weekStart.getTime() + MS_PER_WEEK);

  const [plan, isStudyTime] = await Promise.all([
    readSavedPlan(userId, goalId),
    loadGoalStudyTimes({ from: weekStart, goalId, until, userId }),
  ]);

  return {
    badgeKeys: plan?.items.map((item) => getTrapHunterBadge(item.id).key) ?? [],
    goalId,
    isStudyTime,
  };
}

async function loadAnswers({ userId, weekStart }: { userId: string; weekStart: Date }) {
  const weekDates = { gte: weekStart, lt: new Date(weekStart.getTime() + MS_PER_WEEK) };

  const answers = await db.query.attempts.findMany({
    columns: { answeredAt: true, isCorrect: true, localDate: true, skillId: true },
    where: {
      answeredAt: getLocalDateInstants({ from: weekDates.gte, until: weekDates.lt }),
      localDate: weekDates,
      skillId: { isNotNull: true },
      userId,
    },
  });

  return answers.flatMap((answer) =>
    answer.skillId ? [{ ...answer, skillId: answer.skillId }] : [],
  );
}

async function loadTurnaround({
  answers,
  userId,
  weekStart,
}: {
  answers: Awaited<ReturnType<typeof loadAnswers>>;
  userId: string;
  weekStart: Date;
}) {
  const turnaround = findBiggestTurnaround({ answers, weekStart });

  if (!turnaround) {
    return null;
  }

  const [skill, memory] = await Promise.all([
    db.query.skills.findFirst({ columns: { name: true }, where: { id: turnaround.skillId } }),
    db.query.learnerSkills.findFirst({
      columns: { state: true },
      where: { skillId: turnaround.skillId, userId },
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
  days: readonly StudiedDay[];
  today: Date;
  weekStart: Date;
}): WeeklyRecapDay[] {
  return Array.from({ length: DAYS_PER_WEEK }, (_, index) => {
    const date = addDays(weekStart, index);
    const day = days.find((row) => row.date.getTime() === date.getTime());

    return {
      date,
      isToday: date.getTime() === today.getTime(),
      minutes: toStudiedMinutes(day?.seconds ?? 0),
      studied: day !== undefined,
    };
  });
}

async function loadWeeks({
  goalId,
  today,
  userId,
  weekStart,
}: {
  goalId: string | null;
  today: Date;
  userId: string;
  weekStart: Date;
}) {
  const lastWeekStart = new Date(weekStart.getTime() - MS_PER_WEEK);

  const days = await loadStudiedDays({
    from: lastWeekStart,
    goalId,
    until: new Date(weekStart.getTime() + MS_PER_WEEK),
    userId,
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
    ? await db.query.lessons.findFirst({ columns: { title: true }, where: { id: next.lessonId } })
    : null;

  return next ? { title: lesson?.title ?? next.title } : null;
}

/** Before Sunday, default to last week; new learners use their first week, marked not ready until Sunday. */
async function getDefaultWeekStart({
  goalId,
  today,
  userId,
}: {
  goalId: string | null;
  today: Date;
  userId: string;
}): Promise<Date> {
  const currentWeekStart = getStartOfWeek(today);
  const isSunday = today.getTime() >= currentWeekStart.getTime() + SUNDAY_OFFSET * MS_PER_DAY;

  if (isSunday) {
    return currentWeekStart;
  }

  const studiedBefore = await db.query.learningEvents.findFirst({
    columns: { id: true },
    where: { ...finishedActivities({ goalId, userId }), localDate: { lt: currentWeekStart } },
  });

  return studiedBefore ? new Date(currentWeekStart.getTime() - MS_PER_WEEK) : currentWeekStart;
}

/**
 * One goal's week, or without a goal the learner's across them all, every number counting the same
 * study. Defaults to the last finished week; a prefetched recap retains the day it was read.
 */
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
  const goalId = goal?.id ?? null;
  const today = getDateInTimeZone({ date: now, timeZone });

  const weekStart = input.weekStart
    ? getStartOfWeek(parseLocalDate(input.weekStart))
    : await getDefaultWeekStart({ goalId, today, userId });

  const weekEnd = new Date(weekStart.getTime() + SUNDAY_OFFSET * MS_PER_DAY);
  const from = getStartOfLocalDay({ localDate: weekStart, timeZone });
  const to = getStartOfLocalDay({ localDate: new Date(weekEnd.getTime() + MS_PER_DAY), timeZone });

  const [scope, weekAnswers] = await Promise.all([
    goal && loadScope({ goal, weekStart }),
    loadAnswers({ userId, weekStart }),
  ]);

  const answers = scope
    ? weekAnswers.filter((answer) => scope.isStudyTime(answer.answeredAt))
    : weekAnswers;

  const [weeks, turnaround, badges, challengeWins, buddyAte, stagesCompleted, nextFocus] =
    await Promise.all([
      loadWeeks({ goalId, today, userId, weekStart }),
      loadTurnaround({ answers, userId, weekStart }),
      db.query.milestones.findMany({
        orderBy: { earnedAt: "asc" },
        where: {
          ...(scope && { key: { in: [...scope.badgeKeys] } }),
          earnedAt: { gte: from, lt: to },
          kind: "badge",
          userId,
        },
      }),
      countChallengeWinsBefore(userId, to),
      loadBuddyDiet({
        from,
        scope: scope && { ...scope, skillIds: answers.map((answer) => answer.skillId) },
        to,
        userId,
      }),
      goal ? loadStagesCompleted({ from, goalId: goal.id, to }) : [],
      loadNextFocus(goal),
    ]);

  return {
    recap: {
      ...weeks,
      badges,
      buddyAte,
      challengeWins,
      nextFocus,
      ready: today.getTime() >= weekEnd.getTime(),
      stagesCompleted,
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
