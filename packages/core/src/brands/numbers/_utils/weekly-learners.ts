import { prisma, sql } from "@zoonk/db";
import { DAYS_PER_WEEK, MS_PER_DAY } from "@zoonk/utils/date";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { isCustomerSql, lessonEventsSeenBySql } from "../../_utils/team-only";

const WEEKS = 8;

/** The seven days ending today, or the seven before them: on a Monday morning it's still a full week. */
export type LearningWeek = { people: number; startsOn: string };

function toDay(date: Date): string {
  return date.toISOString().slice(0, "2000-01-01".length);
}

/** `timeZone` is where the person reading is, so the last day is their today. */
type Counting = { now: Date; organizationId: string; timeZone?: string };

function getDayBefore({ now, timeZone = "UTC" }: Pick<Counting, "now" | "timeZone">, days: number) {
  return toDay(new Date(getDateInTimeZone({ date: now, timeZone }).getTime() - days * MS_PER_DAY));
}

/**
 * Only what people do with the company: a goal of theirs on zoonk.com is never counted, and neither
 * is a teammate's on what customers learn.
 */
function companyEvents({ organizationId, weeks, ...clock }: Counting & { weeks: number }) {
  return sql`
    FROM goals goal
    JOIN learning_events event ON event.user_id = goal.user_id AND event.goal_id = goal.id
    LEFT JOIN courses studied ON studied.id = goal.primary_course_id
    WHERE goal.organization_id = ${organizationId}::uuid
      AND (
        (studied.user_id IS NULL AND studied.visibility = 'private')
        OR ${isCustomerSql({ organizationId, userId: sql`goal.user_id` })}
      )
      AND event.local_date > ${getDayBefore(clock, weeks * DAYS_PER_WEEK)}::date
  `;
}

/**
 * How many people finished a lesson with the company in each of its last eight weeks, the newest
 * last. A lesson's day is its learner's own, which east of UTC can already be tomorrow.
 */
export async function countWeeklyFinishers({
  organizationId,
  seesTeam = true,
  ...clock
}: Counting & { seesTeam?: boolean }): Promise<LearningWeek[]> {
  const rows = await prisma.$queryRaw<{ people: number; weeksAgo: number }[]>`
    SELECT
      greatest(0, ${getDayBefore(clock, 0)}::date - event.local_date) / ${DAYS_PER_WEEK}::int AS "weeksAgo",
      count(DISTINCT event.user_id)::int AS people
    ${companyEvents({ ...clock, organizationId, weeks: WEEKS })}
      AND event.kind = 'lesson'
      AND event.ended_at IS NOT NULL
      ${lessonEventsSeenBySql({ seesTeam })}
    GROUP BY 1
  `;

  const byAge = new Map(rows.map(({ people, weeksAgo }) => [weeksAgo, people]));

  return Array.from({ length: WEEKS }, (_, index) => {
    const weeksAgo = WEEKS - 1 - index;

    return {
      people: byAge.get(weeksAgo) ?? 0,
      startsOn: getDayBefore(clock, (weeksAgo + 1) * DAYS_PER_WEEK - 1),
    };
  });
}

/** Everyone who studied with the company in the last seven days, finished or not. */
export async function countRecentLearners(counting: Counting): Promise<number> {
  const [row] = await prisma.$queryRaw<{ people: number }[]>`
    SELECT count(DISTINCT event.user_id)::int AS people
    ${companyEvents({ ...counting, weeks: 1 })}
  `;

  return row?.people ?? 0;
}
