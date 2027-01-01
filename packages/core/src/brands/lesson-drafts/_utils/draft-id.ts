import "server-only";
import { type TransactionClient, eq, tables } from "@zoonk/db";

/** A device picks the id, and one a lesson, a course or another draft has would pass for that one. */
export async function isDraftIdTaken(tx: TransactionClient, id: string): Promise<boolean> {
  const counts = await Promise.all([
    tx.$count(tables.lessons, eq(tables.lessons.id, id)),
    tx.$count(tables.courses, eq(tables.courses.id, id)),
    tx.$count(tables.brandLessonDrafts, eq(tables.brandLessonDrafts.id, id)),
  ]);

  return counts.some((count) => count > 0);
}
