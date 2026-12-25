import { type Filter, type SQL, sql } from "@zoonk/db";
import { type BrandActor } from "./brand-actor";

type Viewer = Pick<BrandActor, "seesTeam">;

/** The courses, chapters or lessons this person or tool may see, on top of whose they are. */
export function contentSeenBy({ seesTeam }: Viewer) {
  return (seesTeam ? {} : { visibility: "public" }) satisfies Filter<"chapters">;
}

export function documentsSeenBy({ seesTeam }: Viewer) {
  return seesTeam ? {} : { audience: "public" as const };
}

const TEAM_COURSE = { userId: { isNull: true }, visibility: "private" } satisfies Filter<"courses">;

/** What someone learns, without a course of the team's for a viewer who mayn't see it. */
export function goalsSeenBy({ seesTeam }: Viewer) {
  return (
    seesTeam ? {} : { NOT: { OR: [{ primaryCourse: TEAM_COURSE }, { sourceCourse: TEAM_COURSE }] } }
  ) satisfies Filter<"goals">;
}

/** The same for the lesson of a learning event `event`. */
export function lessonEventsSeenBySql({ seesTeam }: Viewer): SQL {
  return seesTeam
    ? sql``
    : sql`AND NOT EXISTS (
        SELECT 1 FROM library_lessons lesson
        WHERE lesson.id::text = event.content_ids->>'lessonId'
          AND lesson.owner_id IS NULL AND lesson.visibility = 'private'
      )`;
}

/**
 * Whether `userId` is a customer, and not someone on the team trying what customers get: a company
 * looking over its own academy never reads as people coming.
 */
export function isCustomerSql({
  organizationId,
  userId,
}: {
  organizationId: string;
  userId: SQL;
}): SQL {
  return sql`NOT EXISTS (
    SELECT 1 FROM members teammate
    WHERE teammate.organization_id = ${organizationId}::uuid AND teammate.user_id = ${userId}
  )`;
}
