import "server-only";
import { countGenerationFailures } from "@/data/ai/get-generation-failures";
import { listDailyAiSpendBetween } from "@/data/ai/list-daily-ai-spend";
import { getInbox } from "@/data/inbox/get-inbox";
import { countMissingAudio } from "@/data/media/list-missing-audio";
import { countActiveLearners } from "@/data/stats/count-active-learners";
import { getActiveLearnerTrend } from "@/data/stats/get-active-learner-trend";
import { getDailySignups } from "@/data/stats/get-daily-signups";
import { getLearningTimeTrend } from "@/data/stats/get-learning-time-trend";
import { getRollingDateWindowStarts } from "@/lib/rolling-date-windows";
import { DAYS_PER_WEEK, MS_PER_DAY, toUTCMidnight } from "@zoonk/utils/date";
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
  const byDay = new Map(rows.map((row) => [row.date.toISOString().slice(0, 10), row.count]));

  return Array.from({ length: DAYS_PER_WEEK * 2 }, (_, index) => {
    const day = new Date(start.getTime() + index * MS_PER_DAY);
    return byDay.get(day.toISOString().slice(0, 10)) ?? 0;
  });
}

function halves(daily: number[]): WeekNumber {
  return {
    current: sumOf(daily.slice(DAYS_PER_WEEK)),
    daily,
    previous: sumOf(daily.slice(0, DAYS_PER_WEEK)),
  };
}

/**
 * The last 7 days beside the 7 before, day by day: each tile's number, its comparison and its
 * sparkline come from one read of its 14 days. Active learners are counted per period as well,
 * since someone who studied on three days is one learner. Signups and spend fall on the day they
 * happened in `timeZone`, the staff zone.
 */
export async function loadWeek({ now, timeZone }: { now: Date; timeZone: string }) {
  // Progress is keyed by learner-local date. Close each date after it ends in UTC−12.
  const lastLocalMidnight = getDateInTimeZone({ date: now, timeZone: "Etc/GMT+12" });
  const end = new Date(lastLocalMidnight.getTime() - 1);

  const { currentPeriodStart, previousPeriodStart } = getRollingDateWindowStarts({
    days: DAYS_PER_WEEK,
    lastDay: toUTCMidnight(end),
  });

  const [activeLearners, activeDaily, signups, time, spend] = await Promise.all([
    countActiveLearners({ currentPeriodEnd: end, currentPeriodStart, previousPeriodStart }),
    getActiveLearnerTrend(previousPeriodStart, end, "month"),
    getDailySignups(previousPeriodStart, end, timeZone),
    getLearningTimeTrend(previousPeriodStart, end, "month"),
    listDailyAiSpendBetween(previousPeriodStart, end, timeZone),
  ]);

  return {
    activeLearners: {
      current: activeLearners.currentPeriod,
      daily: toDaily({ rows: activeDaily, start: previousPeriodStart }),
      previous: activeLearners.previousPeriod,
    },
    signups: halves(toDaily({ rows: signups, start: previousPeriodStart })),
    spend: halves(spend.map((row) => row.costUsd)),
    time: halves(toDaily({ rows: time, start: previousPeriodStart })),
  } satisfies Record<string, WeekNumber>;
}
