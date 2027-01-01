import { type SQL, db, sql } from "@zoonk/db";
import { lessonEventsSeenBySql } from "../../_utils/team-only";
import { sharesLearning } from "./named-people";

type Finished = { organizationId: string; userIds: readonly string[] };

/** What they finished on the company's page, which is no part of a job's plan. */
function pageFinishes({ organizationId, userIds }: Finished): SQL {
  return sql`
    UNION ALL
    SELECT user_id, lesson_id::text FROM brand_finishes
    WHERE organization_id = ${organizationId}::uuid AND user_id = ANY(${sql.param(userIds)}::uuid[])
  `;
}

/** How many different lessons each person finished with the company, for those who let it see that. */
export async function countFinishedLessons({
  openingId,
  seesTeam = true,
  ...finished
}: Finished & {
  /** Only the lessons of their plan for this job. */
  openingId?: string;
  seesTeam?: boolean;
}): Promise<Map<string, number>> {
  const { organizationId, userIds } = finished;

  if (userIds.length === 0) {
    return new Map();
  }

  const rows = (
    await db.execute<{ lessons: number; userId: string }>(sql`
    SELECT finished.user_id AS "userId", count(DISTINCT finished.lesson_id)::int AS lessons
    FROM (
      SELECT goal.user_id, event.content_ids->>'lessonId' AS lesson_id
      FROM goals goal
      JOIN learning_events event ON event.user_id = goal.user_id AND event.goal_id = goal.id
      WHERE goal.organization_id = ${organizationId}::uuid
        AND goal.user_id = ANY(${sql.param(userIds)}::uuid[])
        ${openingId ? sql`AND goal.brand_opening_id = ${openingId}::uuid` : sql``}
        AND event.kind = 'lesson'
        AND event.ended_at IS NOT NULL
        ${lessonEventsSeenBySql({ seesTeam })}
      ${openingId ? sql`` : pageFinishes(finished)}
    ) finished
    JOIN brand_people person
      ON person.user_id = finished.user_id
      AND person.organization_id = ${organizationId}::uuid
      AND person.consented_at IS NOT NULL
    GROUP BY 1
  `)
  ).rows;

  return new Map(rows.map(({ lessons, userId }) => [userId, lessons]));
}

export type PageFinish = { finishedAt: string; lessonId: string; title: string };

const MAX_LISTED = 50;

/** The lessons of the company's page someone finished, the newest first, if they let it see that. */
export async function listPageFinishes({
  organizationId,
  userId,
}: {
  organizationId: string;
  userId: string;
}): Promise<PageFinish[]> {
  const finishes = await db.query.brandFinishes.findMany({
    limit: MAX_LISTED,
    orderBy: (row, { asc, desc }) => [desc(row.finishedAt), asc(row.lessonId)],
    where: { organizationId, user: { brandPeople: sharesLearning(organizationId) }, userId },
  });

  return finishes.map(({ finishedAt, lessonId, lessonTitle }) => ({
    finishedAt: finishedAt.toISOString(),
    lessonId,
    title: lessonTitle,
  }));
}
