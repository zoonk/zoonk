import "server-only";
import { type TransactionClient, db, matching, tables } from "@zoonk/db";
import { hasLessonRoom } from "../../lessons/lesson-room";

/**
 * Whether a company may work on its page's lessons, or start one more. One that doesn't pay makes
 * one, live or not, which it goes on changing for free, in every language of its page.
 */
export async function hasDraftRoom(
  { adds = 0, organizationId }: { adds?: number; organizationId: string },
  client: TransactionClient = db,
): Promise<boolean> {
  const [drafts, coming] = await Promise.all([
    client.$count(
      tables.brandLessonDrafts,
      matching.brandLessonDrafts({
        NOT: { asks: { kind: "language" } },
        lessonId: { isNull: true },
        organizationId,
      }),
    ),
    client.$count(
      tables.brandDraftAsks,
      matching.brandDraftAsks({
        kind: { ne: "language" },
        organizationId,
        state: { in: ["reading", "cutting"] },
      }),
    ),
  ]);

  return hasLessonRoom(client, { adds: drafts + coming + adds, organizationId });
}
