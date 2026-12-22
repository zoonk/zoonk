import { prisma, sql } from "@zoonk/db";
import { DAYS_PER_WEEK, MS_PER_DAY, MS_PER_WEEK, toUTCMidnight } from "@zoonk/utils/date";

const WEEKS = 8;

/** The Monday of the week an instant is in. */
function getWeekStart(date: Date): Date {
  const daysSinceMonday = (date.getUTCDay() + DAYS_PER_WEEK - 1) % DAYS_PER_WEEK;
  return new Date(toUTCMidnight(date).getTime() - daysSinceMonday * MS_PER_DAY);
}

export type LearningWeek = { people: number; startsOn: string };

function toDay(date: Date): string {
  return date.toISOString().slice(0, "2000-01-01".length);
}

/** Only what people do with the company: a goal of theirs on zoonk.com is never counted. */
function companyEvents({ organizationId, since }: { organizationId: string; since: Date }) {
  return sql`
    FROM goals goal
    JOIN learning_events event ON event.user_id = goal.user_id AND event.goal_id = goal.id
    WHERE goal.organization_id = ${organizationId}::uuid
      AND event.local_date >= ${toDay(since)}::date
  `;
}

type Counting = { now: Date; organizationId: string };

/**
 * How many people finished a lesson with the company in each of the last eight weeks, this one last.
 * A lesson's day is its learner's own, so a person counts in the week they studied in.
 */
export async function countWeeklyFinishers({
  now,
  organizationId,
}: Counting): Promise<LearningWeek[]> {
  const current = getWeekStart(now).getTime();
  const since = new Date(current - (WEEKS - 1) * MS_PER_WEEK);

  const rows = await prisma.$queryRaw<{ people: number; startsOn: string }[]>`
    SELECT
      to_char(date_trunc('week', event.local_date), 'YYYY-MM-DD') AS "startsOn",
      count(DISTINCT event.user_id)::int AS people
    ${companyEvents({ organizationId, since })}
      AND event.kind = 'lesson'
      AND event.ended_at IS NOT NULL
    GROUP BY 1
  `;

  const byWeek = new Map(rows.map(({ people, startsOn }) => [startsOn, people]));

  return Array.from({ length: WEEKS }, (_, index) => {
    const startsOn = toDay(new Date(since.getTime() + index * MS_PER_WEEK));
    return { people: byWeek.get(startsOn) ?? 0, startsOn };
  });
}

/** Everyone who studied with the company this week, whether or not they finished something. */
export async function countLearnersThisWeek({ now, organizationId }: Counting): Promise<number> {
  const [row] = await prisma.$queryRaw<{ people: number }[]>`
    SELECT count(DISTINCT event.user_id)::int AS people
    ${companyEvents({ organizationId, since: getWeekStart(now) })}
  `;

  return row?.people ?? 0;
}
