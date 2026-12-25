import "server-only";
import { db, tables } from "@zoonk/db";
import { matching } from "../../access/matching";
import { systemDb } from "../../access/system-db";
import { findPointCourse } from "./read-points";

/**
 * Internal workflow bridge: before a lesson is written, so its writer is held to its rules' own words.
 * `placePoints` then looks for them in every lesson.
 */
export async function giveRulesToLessons({
  courseId,
  lessonIds,
  rules,
}: {
  courseId: string;
  /** In the path's order. Null for one that wasn't saved. */
  lessonIds: readonly (string | null)[];
  rules: readonly { id: string; lesson: number }[];
}): Promise<void> {
  const course = await findPointCourse(courseId);

  if (!course) {
    return;
  }

  const client = systemDb(db, course.organizationId);
  const byLesson = Map.groupBy(rules, ({ lesson }) => lessonIds[lesson] ?? null);

  await Promise.all(
    [...byLesson].map(([lessonId, given]) =>
      client
        .update(tables.teamsPoints)
        .set({ lessonId })
        .where(
          matching.teamsPoints({
            id: { in: given.map(({ id }) => id) },
            settledById: { isNull: true },
            state: "open",
          }),
        ),
    ),
  );
}
