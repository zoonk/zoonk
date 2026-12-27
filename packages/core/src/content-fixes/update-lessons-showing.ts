import "server-only";
import { db, matching, tables } from "@zoonk/db";
import { type SharedUnit, findLessonsShowing } from "./_utils/lessons-showing";

/**
 * Internal workflow bridge for the work an applied word, sentence or icon fix owes: every lesson
 * that shows it moves its version, so each app and client holding one loads it again. Each lesson is
 * its own statement, so this never holds one lesson while it waits for another, and a lesson a
 * later write already moved keeps its newer time.
 */
export async function updateLessonsShowing(unit: SharedUnit): Promise<void> {
  const lessonIds = await findLessonsShowing(db, unit);

  for (const id of lessonIds) {
    const now = new Date();

    // oxlint-disable-next-line no-await-in-loop -- A common word shows in thousands of lessons: one lesson per statement keeps row locks short and the pool free.
    await db
      .update(tables.lessons)
      .set({ updatedAt: now })
      .where(matching.lessons({ id, updatedAt: { lt: now } }));
  }
}
