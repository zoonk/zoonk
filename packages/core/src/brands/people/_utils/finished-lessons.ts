import { queryRows, sql } from "@zoonk/db";
import { lessonEventsSeenBySql } from "../../_utils/team-only";

/** How many different lessons each person finished with the company, for those who let it see that. */
export async function countFinishedLessons({
  openingId,
  organizationId,
  seesTeam = true,
  userIds,
}: {
  /** Only the lessons of their plan for this job. */
  openingId?: string;
  organizationId: string;
  seesTeam?: boolean;
  userIds: readonly string[];
}): Promise<Map<string, number>> {
  if (userIds.length === 0) {
    return new Map();
  }

  const rows = await queryRows(
    sql`
    SELECT
      goal.user_id AS "userId",
      count(DISTINCT event.content_ids->>'lessonId')::int AS lessons
    FROM goals goal
    JOIN brand_people person
      ON person.user_id = goal.user_id
      AND person.organization_id = goal.organization_id
      AND person.consented_at IS NOT NULL
    JOIN learning_events event ON event.user_id = goal.user_id AND event.goal_id = goal.id
    WHERE goal.organization_id = ${organizationId}::uuid
      AND goal.user_id = ANY(${userIds}::uuid[])
      ${openingId ? sql`AND goal.brand_opening_id = ${openingId}::uuid` : sql``}
      AND event.kind = 'lesson'
      AND event.ended_at IS NOT NULL
      ${lessonEventsSeenBySql({ seesTeam })}
    GROUP BY 1
  `,
    { lessons: "pg/int4@1", userId: "pg/text@1" },
  );

  return new Map(rows.map(({ lessons, userId }) => [userId, lessons]));
}
