import { AdminSection } from "@/components/admin-section";
import { listUserActivity } from "@/data/users/list-user-activity";
import { getAdminTimeZone } from "@/lib/admin-time-zone";
import { formatCount, formatDay, formatMonth } from "@/lib/format";
import { formatDuration } from "@/lib/format-duration";
import { getRequestInstant } from "@zoonk/core/learner/facts/request-instant";
import { type ChartPointDetail } from "@zoonk/ui/components/chart-inspector";
import {
  ContributionCalendar,
  ContributionCalendarContent,
  ContributionCalendarDay,
  ContributionCalendarGrid,
  ContributionCalendarLegend,
  ContributionCalendarLegendLabel,
  ContributionCalendarLegendSwatch,
  ContributionCalendarPeriod,
  ContributionCalendarViewport,
  ContributionCalendarWeek,
} from "@zoonk/ui/components/contribution-calendar";
import { chunk } from "@zoonk/utils/chunk";
import {
  getContributionCalendarDateKey,
  getContributionCalendarDateRange,
  getContributionCalendarDates,
  getContributionCalendarMonthDate,
  getContributionCalendarWeekKey,
} from "@zoonk/utils/contribution-calendar";
import { DAYS_PER_WEEK } from "@zoonk/utils/date";

/** Blue means studied, as on the learner's own Activity page. */
const INTENSITY_CLASSES = [
  "bg-surface-3",
  "bg-success/25",
  "bg-success/45",
  "bg-success/70",
  "bg-success",
] as const;

const LEVELS = INTENSITY_CLASSES.length - 1;

/** Relative bands, so quieter days still tell apart from busier ones. */
function intensityClass({
  longest,
  seconds,
}: {
  longest: number;
  seconds: number | undefined;
}): string {
  if (seconds === undefined) {
    return INTENSITY_CLASSES[0];
  }

  if (longest === 0) {
    return INTENSITY_CLASSES[1];
  }

  return INTENSITY_CLASSES[Math.max(1, Math.ceil((seconds / longest) * LEVELS))] ?? "";
}

type ActivityDay = { date: Date; index: number; row?: { timeSpentSeconds: number } };

function ActivityWeek({ longest, week }: { longest: number; week: ActivityDay[] }) {
  const month = getContributionCalendarMonthDate(week);

  return (
    <ContributionCalendarWeek>
      {month ? <ContributionCalendarPeriod>{formatMonth(month)}</ContributionCalendarPeriod> : null}
      {week.map((day) => (
        <ContributionCalendarDay
          className={intensityClass({ longest, seconds: day.row?.timeSpentSeconds })}
          index={day.index}
          key={day.index}
        />
      ))}
    </ContributionCalendarWeek>
  );
}

const TITLE_ID = "user-activity-title";

/** A phone shows the last 26 weeks, fitted to its column, as the learner's own Activity page does. */
const PHONE_WEEKS = 26;

/** The last 12 months, a square a day, as the learner's own Activity page draws them. */
export async function UserActivity({ userId }: { userId: string }) {
  const range = getContributionCalendarDateRange({
    now: await getRequestInstant(),
    timeZone: await getAdminTimeZone(),
  });

  const rows = await listUserActivity(userId, range.startDate);
  const byDay = new Map(rows.map((row) => [getContributionCalendarDateKey(row.date), row]));
  const longest = Math.max(0, ...rows.map((row) => row.timeSpentSeconds));

  const days = getContributionCalendarDates(range).map((date, index) => ({
    date,
    index,
    row: byDay.get(getContributionCalendarDateKey(date)),
  }));

  const details = days.map(({ date, row }): ChartPointDetail => [
    formatDay(date),
    row ? formatDuration(row.timeSpentSeconds) : "No study",
    row && row.lessonsCompleted > 0 ? formatCount(row.lessonsCompleted, "lesson") : undefined,
  ]);

  const weeks = chunk(days, DAYS_PER_WEEK);
  const studied = days.filter((day) => day.row).length;

  const studiedRecently = weeks
    .slice(-PHONE_WEEKS)
    .flat()
    .filter((day) => day.row).length;

  return (
    <AdminSection
      action={
        <ContributionCalendarLegend aria-label="Study time from less to more">
          <ContributionCalendarLegendLabel>Less</ContributionCalendarLegendLabel>
          {INTENSITY_CLASSES.map((className) => (
            <ContributionCalendarLegendSwatch className={className} key={className} />
          ))}
          <ContributionCalendarLegendLabel>More</ContributionCalendarLegendLabel>
        </ContributionCalendarLegend>
      }
      description={
        <>
          <span className="max-sm:hidden">Studied on {formatCount(studied, "day")}</span>
          <span className="sm:hidden">Studied on {formatCount(studiedRecently, "day")}</span>
        </>
      }
      title={
        <span id={TITLE_ID}>
          <span className="max-sm:hidden">The last 12 months</span>
          <span className="sm:hidden">The last 6 months</span>
        </span>
      }
    >
      <ContributionCalendar
        aria-labelledby={TITLE_ID}
        recentOnPhone
        defaultIndex={Math.max(
          0,
          days.findLastIndex((day) => day.row),
        )}
        details={details}
        weeks={weeks.length}
      >
        <ContributionCalendarViewport className="max-lg:scrollbar-thin">
          <ContributionCalendarContent>
            <ContributionCalendarGrid aria-label="Study time by day">
              {weeks.map((week) => (
                <ActivityWeek
                  key={getContributionCalendarWeekKey(week)}
                  longest={longest}
                  week={week}
                />
              ))}
            </ContributionCalendarGrid>
          </ContributionCalendarContent>
        </ContributionCalendarViewport>
      </ContributionCalendar>
    </AdminSection>
  );
}
