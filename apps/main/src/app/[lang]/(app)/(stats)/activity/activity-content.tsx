import { getLearningActivity } from "@zoonk/core/progress/get-learning-activity";
import { getSession } from "@zoonk/core/users/get-session";
import { MENU_URLS } from "@zoonk/learner-web/lib/menu-urls";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { ProgressContent } from "../_components/progress-content";
import { ProgressEmptyState } from "../_components/progress-empty-state";
import { StatsCalendarSkeleton } from "../_components/stats-calendar";
import { ActivityCalendar } from "./activity-calendar";
import { ActivityTotals, DaysStudied } from "./activity-stats";

/** Any learning day counts, a day of only reviews or practice too. */
export async function ActivityContent() {
  const [activity, session] = await Promise.all([getLearningActivity(), getSession()]);

  if (!(activity && activity.learningDays > 0)) {
    return <ProgressEmptyState isAuthenticated={Boolean(session)} next={MENU_URLS.activity} />;
  }

  return (
    <ProgressContent>
      <div className="flex flex-col gap-4">
        <DaysStudied days={activity.learningDays} />
        <ActivityCalendar days={activity.days} />
      </div>
      <ActivityTotals activity={activity} />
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
