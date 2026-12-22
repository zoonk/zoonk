import "server-only";
import { type Sql, prisma, sql } from "@zoonk/db";

/** Lessons finished in goals that started with this company; the rest of a person's study isn't its business. */
export function finishedWithSql(organizationId: string): Sql {
  return sql`learning_events event JOIN goals goal ON goal.id = event.goal_id
    WHERE goal.organization_id = ${organizationId}::uuid AND event.kind = 'lesson' AND event.ended_at IS NOT NULL`;
}

export type Finished = { goalId: string; last: Date; lessons: number; userId: string };

export function countFinished({
  organizationId,
  userIds,
}: {
  organizationId: string;
  userIds: readonly string[];
}): Promise<Finished[]> {
  return userIds.length === 0
    ? Promise.resolve([])
    : prisma.$queryRaw<Finished[]>(sql`
        SELECT goal.id::text AS "goalId", goal.user_id::text AS "userId",
          count(DISTINCT COALESCE(event.content_ids ->> 'lessonId', event.id::text))::int AS lessons,
          max(event.ended_at) AS last
        FROM ${finishedWithSql(organizationId)} AND goal.user_id = ANY(${[...userIds]}::uuid[])
        GROUP BY goal.id, goal.user_id`);
}
