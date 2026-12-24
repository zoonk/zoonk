import "server-only";
import { and, prisma } from "@zoonk/db";
import {
  type ContributionCalendarDateRange,
  getContributionCalendarDateKey,
  getContributionCalendarDateRangeFromEndDate,
  getContributionCalendarDates,
} from "@zoonk/utils/contribution-calendar";
import {
  type ProgressHistoryOptions,
  dailyProgressInWindow,
  readLifetimeDailyProgress,
} from "./_utils/daily-progress-rows";
import { getProgressSession } from "./_utils/progress-cache";
import {
  type LearningActivityTotals,
  getLearningActivityTotals,
} from "./get-learning-activity-totals";
import { getRequestProgressDateContext } from "./get-request-date-context";
import { LEARNING_DAY_WHERE, isLearningDay } from "./progress-metrics";

/** Dates are learner-local labels; a day with anything finished is a learning day. */
export type LearningActivityDay = {
  date: Date;
  /** Everything finished that day: lessons, replays, reviews, practice, calls, mocks and tests. */
  lessonCompletions: number;
  studied: boolean;
  timeSpentSeconds: number;
};

export type LearningActivityData = LearningActivityTotals & { days: LearningActivityDay[] };

type LearningActivityRow = Awaited<ReturnType<typeof listLearningActivityRows>>[number];

type LearningActivityDateQuery = ContributionCalendarDateRange & { userId: string };

function listLearningActivityRows({ endDate, startDate, userId }: LearningActivityDateQuery) {
  return prisma.orm.public.DailyProgress.where(LEARNING_DAY_WHERE)
    .where((row) => and(row.date.gte(startDate), row.date.lte(endDate), row.userId.eq(userId)))
    .orderBy((row) => row.date.asc())
    .all();
}

function buildLearningActivityDay({
  date,
  row,
}: {
  date: Date;
  row: LearningActivityRow | undefined;
}): LearningActivityDay {
  return {
    date,
    lessonCompletions: row?.lessonsCompleted ?? 0,
    studied: row !== undefined,
    timeSpentSeconds: row?.timeSpentSeconds ?? 0,
  };
}

function buildLearningActivityDays({
  endDate,
  rows,
  startDate,
}: {
  endDate: Date;
  rows: LearningActivityRow[];
  startDate: Date;
}): LearningActivityDay[] {
  const learningDays = new Map(rows.map((row) => [getContributionCalendarDateKey(row.date), row]));
  const dates = getContributionCalendarDates({ endDate, startDate });

  return dates.map((date) =>
    buildLearningActivityDay({ date, row: learningDays.get(getContributionCalendarDateKey(date)) }),
  );
}

async function findLearningActivityDays({
  endDate,
  startDate,
  userId,
  history,
}: ContributionCalendarDateRange & ProgressHistoryOptions & { userId: string }): Promise<
  LearningActivityDay[]
> {
  const rows =
    history === "lifetime"
      ? dailyProgressInWindow({
          endDate,
          rows: await readLifetimeDailyProgress(userId),
          startDate,
        }).filter((row) => isLearningDay(row))
      : await listLearningActivityRows({ endDate, startDate, userId });

  return buildLearningActivityDays({ endDate, rows, startDate });
}

/** Returns 53 weeks of local dates plus lifetime totals; null without a session. */
export async function getLearningActivity({
  history,
}: ProgressHistoryOptions = {}): Promise<LearningActivityData | null> {
  "use cache: private";

  const [session, dateContext] = await Promise.all([
    getProgressSession(),
    getRequestProgressDateContext(),
  ]);

  if (!session) {
    return null;
  }

  const dateRange = getContributionCalendarDateRangeFromEndDate(dateContext.currentDate);

  const [days, totals] = await Promise.all([
    findLearningActivityDays({ ...dateRange, history, userId: session.user.id }),
    history ? getLearningActivityTotals({ history }) : getLearningActivityTotals(),
  ]);

  return totals ? { ...totals, days } : null;
}
