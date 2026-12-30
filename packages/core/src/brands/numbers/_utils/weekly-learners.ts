import { db, sql } from "@zoonk/db";
import { DAYS_PER_WEEK, MS_PER_DAY } from "@zoonk/utils/date";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { isCustomerSql, lessonEventsSeenBySql } from "../../_utils/team-only";

const WEEKS = 8;

/** The seven days ending today, or the seven before them: on a Monday morning it's still a full week. */
export type LearningWeek = { finished: number; startsOn: string };

function toDay(date: Date): string {
  return date.toISOString().slice(0, "2000-01-01".length);
}

/** `timeZone` is where the person reading is, so the last day is their today. */
type Counting = { now: Date; organizationId: string; timeZone?: string };

function getDayBefore({ now, timeZone = "UTC" }: Pick<Counting, "now" | "timeZone">, days: number) {
  return toDay(new Date(getDateInTimeZone({ date: now, timeZone }).getTime() - days * MS_PER_DAY));
}

/** Only what people do in a goal with the company: one of theirs on zoonk.com is never counted. */
function companyEvents({ organizationId, weeks, ...clock }: Counting & { weeks: number }) {
  return sql`
    FROM goals goal
    JOIN learning_events event ON event.user_id = goal.user_id AND event.goal_id = goal.id
    WHERE goal.organization_id = ${organizationId}::uuid
      AND event.local_date > ${getDayBefore(clock, weeks * DAYS_PER_WEEK)}::date
  `;
}

/** Finishes on the company's page, which name nobody. Its team isn't in them. */
function pageDays({ organizationId, weeks, ...clock }: Counting & { weeks: number }) {
  return sql`
    FROM brand_lesson_days counted
    JOIN library_lessons lesson ON lesson.id = counted.lesson_id
    WHERE lesson.organization_id = ${organizationId}::uuid
      AND counted.day > ${getDayBefore(clock, weeks * DAYS_PER_WEEK)}::date
  `;
}

/**
 * How many times a lesson was finished with the company in each of its last eight weeks, the newest
 * last: on its page, and in its jobs' and team's plans. A lesson's day is its learner's own, or UTC's
 * on the page, which can already be tomorrow.
 */
export async function countWeeklyFinishes({
  organizationId,
  seesTeam = true,
  ...clock
}: Counting & { seesTeam?: boolean }): Promise<LearningWeek[]> {
  const counting = { ...clock, organizationId, weeks: WEEKS };

  const rows = (
    await db.execute<{ finished: number; weeksAgo: number }>(sql`
    SELECT
      greatest(0, ${getDayBefore(clock, 0)}::date - done.day) / ${DAYS_PER_WEEK}::int AS "weeksAgo",
      sum(done.finished)::int AS finished
    FROM (
      SELECT event.local_date AS day, 1 AS finished
      ${companyEvents(counting)}
        AND event.kind = 'lesson'
        AND event.ended_at IS NOT NULL
        ${lessonEventsSeenBySql({ seesTeam })}
      UNION ALL
      SELECT counted.day, counted.finished ${pageDays(counting)}
    ) done
    GROUP BY 1
  `)
  ).rows;

  const byAge = new Map(rows.map(({ finished, weeksAgo }) => [weeksAgo, finished]));

  return Array.from({ length: WEEKS }, (_, index) => {
    const weeksAgo = WEEKS - 1 - index;

    return {
      finished: byAge.get(weeksAgo) ?? 0,
      startsOn: getDayBefore(clock, (weeksAgo + 1) * DAYS_PER_WEEK - 1),
    };
  });
}

/**
 * Whether anyone else opened a lesson of the company's page, or finished one in a plan with it, in
 * those weeks: someone trying their own lessons doesn't read as people coming to them.
 */
export async function hasOtherLearners({
  userId,
  ...counting
}: Counting & { userId: string }): Promise<boolean> {
  const rows = (
    await db.execute<Record<string, unknown>>(sql`
    SELECT 1
    WHERE EXISTS (
      SELECT 1
      ${companyEvents({ ...counting, weeks: WEEKS })}
        AND event.kind = 'lesson'
        AND event.ended_at IS NOT NULL
        AND event.user_id <> ${userId}::uuid
    ) OR EXISTS (SELECT 1 ${pageDays({ ...counting, weeks: WEEKS })} AND counted.opened > 0)
  `)
  ).rows;

  return rows.length > 0;
}

/**
 * Every customer who studied with the company in the last seven days, or finished a lesson on its page
 * by name. What it could subscribe to see is never its own team.
 */
export async function countRecentLearners(counting: Counting): Promise<number> {
  const { organizationId, ...clock } = counting;

  const [row] = (
    await db.execute<{ people: number }>(sql`
    SELECT count(DISTINCT learner.user_id)::int AS people
    FROM (
      SELECT event.user_id ${companyEvents({ ...counting, weeks: 1 })}
      UNION ALL
      SELECT user_id FROM brand_finishes
      WHERE organization_id = ${organizationId}::uuid
        AND finished_at::date > ${getDayBefore(clock, DAYS_PER_WEEK)}::date
    ) learner
    WHERE ${isCustomerSql({ organizationId, userId: sql`learner.user_id` })}
  `)
  ).rows;

  return row?.people ?? 0;
}
