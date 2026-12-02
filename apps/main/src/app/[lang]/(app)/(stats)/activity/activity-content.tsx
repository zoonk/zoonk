import { getMenu } from "@/lib/menu";
import {
  type LearningActivityDay,
  getLearningActivity,
} from "@zoonk/core/progress/get-learning-activity";
import { getSession } from "@zoonk/core/users/get-session";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { getExtracted } from "next-intl/server";
import { ProgressContent } from "../_components/progress-content";
import { ProgressEmptyState } from "../_components/progress-empty-state";
import { StatsCalendarSkeleton } from "../_components/stats-calendar";
import { lastWeeks } from "./_utils/last-weeks";
import { ActivityChart, ActivityWeeks } from "./activity-chart";
import { type ActivityPeriod, ActivityPeriods } from "./activity-periods";
import { ActivityTotals, DaysStudied } from "./activity-stats";

const PERIOD_WEEKS = { month: 5, quarter: 13, year: 53 } as const satisfies Record<
  ActivityPeriod,
  number
>;

async function getPeriodView({
  days,
  label,
  period,
}: {
  days: LearningActivityDay[];
  label: string;
  period: ActivityPeriod;
}) {
  const studied = days.filter((day) => day.lessonCompletions > 0);

  return {
    grid:
      period === "year" ? (
        <ActivityChart
          days={days}
          recentOnPhone={false}
          title={label}
          titleHidden
          titleId="activity-year-title"
        />
      ) : (
        <ActivityWeeks days={days} label={label} />
      ),
    label,
    readout: <DaysStudied days={studied.length} />,
    totals: (
      <ActivityTotals
        activity={{
          totalLearningSeconds: studied.reduce((total, day) => total + day.timeSpentSeconds, 0),
          totalLessonCompletions: studied.reduce((total, day) => total + day.lessonCompletions, 0),
        }}
      />
    ),
  };
}

/** Any learning day counts, a day of only reviews or practice too. */
export async function ActivityContent() {
  const [activity, session, t] = await Promise.all([
    getLearningActivity(),
    getSession(),
    getExtracted(),
  ]);

  if (!(activity && activity.learningDays > 0)) {
    return <ProgressEmptyState isAuthenticated={Boolean(session)} next={getMenu("activity").url} />;
  }

  const labels = {
    month: t("Past month"),
    quarter: t("Past 3 months"),
    year: t("Past year"),
  } satisfies Record<ActivityPeriod, string>;

  const [month, quarter, year] = await Promise.all(
    (["month", "quarter", "year"] as const).map((period) =>
      getPeriodView({
        days: lastWeeks(activity.days, PERIOD_WEEKS[period]),
        label: labels[period],
        period,
      }),
    ),
  );

  if (!(month && quarter && year)) {
    return null;
  }

  return (
    <ProgressContent>
      <ActivityPeriods views={{ month, quarter, year }} />
    </ProgressContent>
  );
}

export function ActivityContentSkeleton() {
  return (
    <ProgressContent aria-hidden="true">
      <div className="flex flex-col gap-4">
        <Skeleton className="h-10 w-48" />
        <StatsCalendarSkeleton />
      </div>
      <Skeleton className="h-9 w-56" />
    </ProgressContent>
  );
}
