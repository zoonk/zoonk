import { AdminBarChart } from "@/components/admin-bar-chart";
import { AdminSection } from "@/components/admin-section";
import { listUserActivity } from "@/data/users/list-user-activity";
import { getAdminTimeZone } from "@/lib/admin-time-zone";
import { formatCount, formatDay } from "@/lib/format";
import { getRequestInstant } from "@zoonk/core/learner/facts/request-instant";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";

const DAYS = 30;

/** The last 30 days, a bar a day: whether they are studying now, and when they stopped. */
export async function UserStudyChart({ userId }: { userId: string }) {
  const today = getDateInTimeZone({
    date: await getRequestInstant(),
    timeZone: await getAdminTimeZone(),
  });

  const start = new Date(today.getTime() - (DAYS - 1) * MS_PER_DAY);
  const rows = await listUserActivity(userId, start);
  const byDay = new Map(rows.map((row) => [toIsoDay(row.date), row]));

  const points = Array.from({ length: DAYS }, (_, index) => {
    const day = new Date(start.getTime() + index * MS_PER_DAY);

    return {
      label: formatDay(day, { year: false }),
      value: byDay.get(toIsoDay(day))?.timeSpentSeconds ?? 0,
    };
  });

  const studied = points.filter((point) => point.value > 0).length;

  return (
    <AdminSection
      description={
        studied > 0
          ? `Time recorded on ${formatCount(studied, "day")} of the last ${DAYS}`
          : `No time recorded in the last ${DAYS} days`
      }
      title="Study time"
    >
      {studied > 0 ? (
        <AdminBarChart
          className="h-44 w-full"
          format="duration"
          label="Study time a day, the last 30 days"
          points={points}
        />
      ) : null}
    </AdminSection>
  );
}
