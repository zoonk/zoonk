import "server-only";
import { type TransactionClient, db, matching, tables } from "@zoonk/db";
import { hasLessonRoom } from "../../lessons/lesson-room";

/**
 * Whether a company may work on its page's lessons, or start one more. One that doesn't pay makes
 * one, live or not, which it goes on changing for free.
 */
export async function hasDraftRoom(
  { adds = 0, organizationId }: { adds?: number; organizationId: string },
  client: TransactionClient = db,
): Promise<boolean> {
  const drafts = await client.$count(
    tables.brandLessonDrafts,
    matching.brandLessonDrafts({ lessonId: { isNull: true }, organizationId }),
  );

  return hasLessonRoom(client, { adds: drafts + adds, organizationId });
}
