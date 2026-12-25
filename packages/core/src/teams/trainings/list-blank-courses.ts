import "server-only";
import { db } from "@zoonk/db";
import { BY_HAND } from "./find-teachable-course";

/** Of these, the ones with nothing to read: they have no lesson, or only ones somebody hasn't written in yet. */
export async function listBlankCourses(courseIds: readonly string[]): Promise<ReadonlySet<string>> {
  const blank = await db.query.courses.findMany({
    columns: { id: true },
    where: {
      NOT: {
        homeChapters: {
          homeLessons: { OR: [{ contentStatus: "completed" }, { promptVersion: { ne: BY_HAND } }] },
        },
      },
      id: { in: [...courseIds] },
      outlineStatus: "completed",
    },
  });

  return new Set(blank.map(({ id }) => id));
}
