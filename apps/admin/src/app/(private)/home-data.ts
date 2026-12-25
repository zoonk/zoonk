import "server-only";
import { countGenerationFailures } from "@/data/ai/get-generation-failures";
import { listDailyAiSpendBetween } from "@/data/ai/list-daily-ai-spend";
import { getInbox } from "@/data/inbox/get-inbox";
import { countMissingAudio } from "@/data/media/list-missing-audio";
import { getActiveLearnerTrend } from "@/data/stats/get-active-learner-trend";
import { getDailySignups } from "@/data/stats/get-daily-signups";
import { getLearningTimeTrend } from "@/data/stats/get-learning-time-trend";
import { getPeriodActiveLearners } from "@/data/stats/get-period-active-learners";
import { type SignupRetentionRow, getSignupRetention } from "@/data/stats/get-signup-retention";
import { getRollingDateWindowStarts } from "@/lib/rolling-date-windows";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { DAYS_PER_WEEK, MS_PER_DAY, MS_PER_WEEK, toUTCMidnight } from "@zoonk/utils/date";
import { sumOf } from "@zoonk/utils/number";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { type Route } from "next";

export type AttentionItem = {
  byState?: { count: number; state: "failed" | "stuck" }[];
  count: number;
  /** Something broke, where the other rows are work waiting its turn. */
  failed?: boolean;
  href: Route;
  oldest?: Date | null;
  title: string;
};

/** Only what has something waiting: an empty queue isn't shown. */
export async function loadAttention() {
  const [inbox, failures, missingAudio] = await Promise.all([
    getInbox(),
    countGenerationFailures(),
    countMissingAudio(),
  ]);

  const failed = sumOf(failures.map((row) => row.failed));
  const stuck = sumOf(failures.map((row) => row.stuck));

  const queues: AttentionItem[] = [
    {
      count: inbox.feedback.count,
      href: "/feedback/messages",
      oldest: inbox.feedback.oldest,
      title: "Feedback",
    },
    {
      count: inbox.disputedRecordings.count,
      href: "/feedback/recordings",
      oldest: inbox.disputedRecordings.oldest,
      title: "Disputed recordings",
    },
    {
      count: inbox.contentFixes.count,
      href: "/content-fixes",
      oldest: inbox.contentFixes.oldest,
      title: "Content fixes",
    },
    {
      count: inbox.sourceChanges.count,
      href: "/review-flags",
      oldest: inbox.sourceChanges.oldest,
      title: "Source changes",
    },
    {
      count: inbox.accountDeletions.count,
      href: "/account-deletions",
      oldest: inbox.accountDeletions.oldest,
      title: "Account deletions",
    },
    {
      count: inbox.lawChanges.count,
      href: "/law-changes",
      oldest: inbox.lawChanges.oldest,
      title: "Law changes",
    },
    {
      count: inbox.pageDisputes.count,
      href: "/page-disputes",
      oldest: inbox.pageDisputes.oldest,
      title: "Page disputes",
    },
    { count: inbox.teams.count, href: "/teams", oldest: inbox.teams.oldest, title: "Teams" },
  ];

  const alerts: AttentionItem[] = [
    {
      byState: [
        { count: failed, state: "failed" as const },
        { count: stuck, state: "stuck" as const },
      ].filter((part) => part.count > 0),
      count: failed + stuck,
      failed: failed > 0,
      href: "/ai?tab=failed",
      title: "Failed or stuck AI runs",
    },
    { count: missingAudio, href: "/media/missing-audio", title: "Missing audio" },
  ];

  return {
    alerts: alerts.filter((row) => row.count > 0),
    queues: queues.filter((row) => row.count > 0),
  };
}

export type WeekNumber = {
  current: number;
  /** One value a day, the 7 days before first and then the last 7. */
  daily: number[];
  previous: number;
};

/** Daily rows exist only for days with something in them, so the days without read zero. */
function toDaily({
  rows,
  start,
}: {
  rows: { count: number; date: Date }[];
  start: Date;
}): number[] {
  const byDay = new Map(rows.map((row) => [toIsoDay(row.date), row.count]));

  return Array.from({ length: DAYS_PER_WEEK * 2 }, (_, index) => {
    const day = new Date(start.getTime() + index * MS_PER_DAY);
    return byDay.get(toIsoDay(day)) ?? 0;
  });
}

function halves(daily: number[]): WeekNumber {
  return {
    current: sumOf(daily.slice(DAYS_PER_WEEK)),
    daily,
    previous: sumOf(daily.slice(0, DAYS_PER_WEEK)),
  };
}

type Cohort = { end: Date; start: Date; previousStart: Date };

/** The newest Monday–Sunday signup week whose entire study window has closed in all zones. */
function signupWeek({ lastDay, weeks }: { lastDay: Date; weeks: number }): Cohort {
  const end = new Date(lastDay.getTime() - lastDay.getUTCDay() * MS_PER_DAY - weeks * MS_PER_WEEK);

  const { currentPeriodStart, previousPeriodStart } = getRollingDateWindowStarts({
    days: DAYS_PER_WEEK,
    lastDay: end,
  });

  return { end, previousStart: previousPeriodStart, start: currentPeriodStart };
}

function retention({
  cohort,
  rows,
  window,
}: {
  cohort: Cohort;
  rows: SignupRetentionRow[];
  window: "week2" | "week5";
}) {
  function rate(start: Date) {
    const row = rows.find((week) => week.signupWeek.getTime() === start.getTime());

    return {
      denominator: row?.[`${window}Eligible`] ?? 0,
      numerator: row?.[`${window}Retained`] ?? 0,
    };
  }

  return { cohort, current: rate(cohort.start), previous: rate(cohort.previousStart) };
}

export async function loadWeek({ now, timeZone }: { now: Date; timeZone: string }) {
  // Progress is keyed by learner-local date. Close each date after it ends in UTC−12.
  const lastLocalMidnight = getDateInTimeZone({ date: now, timeZone: "Etc/GMT+12" });
  const end = toUTCMidnight(new Date(lastLocalMidnight.getTime() - 1));

  const { currentPeriodStart: start, previousPeriodStart } = getRollingDateWindowStarts({
    days: DAYS_PER_WEEK,
    lastDay: end,
  });

  const week2 = signupWeek({ lastDay: end, weeks: 2 });
  const week5 = signupWeek({ lastDay: end, weeks: 5 });

  const [current, previous, daily, signups, time, spend, rows] = await Promise.all([
    getPeriodActiveLearners(start, end),
    getPeriodActiveLearners(previousPeriodStart, new Date(start.getTime() - MS_PER_DAY)),
    getActiveLearnerTrend(previousPeriodStart, end, "month"),
    getDailySignups(previousPeriodStart, end, timeZone),
    getLearningTimeTrend(previousPeriodStart, end, "month"),
    listDailyAiSpendBetween(previousPeriodStart, end, timeZone),
    getSignupRetention(week5.previousStart, week2.end, timeZone),
  ]);

  function learners(metric: "active" | "finishers"): WeekNumber {
    return {
      current: current[metric],
      daily: toDaily({
        rows: daily.map((row) => ({ count: row[metric], date: row.date })),
        start: previousPeriodStart,
      }),
      previous: previous[metric],
    };
  }

  return {
    activeLearners: learners("active"),
    finishers: learners("finishers"),
    period: { end, start },
    repeat: {
      current: { denominator: current.active, numerator: current.repeat },
      previous: { denominator: previous.active, numerator: previous.repeat },
    },
    signups: halves(toDaily({ rows: signups, start: previousPeriodStart })),
    spend: halves(spend.map((row) => row.costUsd)),
    time: halves(toDaily({ rows: time, start: previousPeriodStart })),
    week2: retention({ cohort: week2, rows, window: "week2" }),
    week5: retention({ cohort: week5, rows, window: "week5" }),
  };
}
