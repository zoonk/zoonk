import { type Sql, sql } from "@zoonk/db";
import { type BrandActor } from "./brand-actor";

type Viewer = Pick<BrandActor, "seesTeam">;

/** The courses, chapters or lessons this person or tool may see, on top of whose they are. */
export function contentSeenBy({ seesTeam }: Viewer) {
  return seesTeam ? {} : { visibility: "public" as const };
}

export function documentsSeenBy({ seesTeam }: Viewer) {
  return seesTeam ? {} : { audience: "public" as const };
}

const TEAM_COURSE = { userId: null, visibility: "private" as const };

/** What someone learns, without a course of the team's for a viewer who mayn't see it. */
export function goalsSeenBy({ seesTeam }: Viewer) {
  return seesTeam
    ? {}
    : { NOT: { OR: [{ primaryCourse: TEAM_COURSE }, { sourceCourse: TEAM_COURSE }] } };
}

/** The same for the lesson of a learning event `event`. */
export function lessonEventsSeenBySql({ seesTeam }: Viewer): Sql {
  return seesTeam
    ? sql``
    : sql`AND NOT EXISTS (
        SELECT 1 FROM library_lessons lesson
        WHERE lesson.id::text = event.content_ids->>'lessonId'
          AND lesson.owner_id IS NULL AND lesson.visibility = 'private'
      )`;
}
