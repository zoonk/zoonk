import "server-only";
import { type TransactionClient, db, matching, tables } from "@zoonk/db";
import { findBrandSubscription } from "../../sites/subscription";

/**
 * Whether a company may work on this lesson. One that doesn't pay makes one, which it goes on
 * changing for free.
 */
export async function hasDraftRoom(
  { id, organizationId }: { id: string; organizationId: string },
  client: TransactionClient = db,
): Promise<boolean> {
  if (await findBrandSubscription({ db: client, organizationId })) {
    return true;
  }

  const [drafts, lessons] = await Promise.all([
    client.$count(
      tables.brandLessonDrafts,
      matching.brandLessonDrafts({
        NOT: { OR: [{ id }, { lessonId: id }] },
        lessonId: { isNull: true },
        organizationId,
      }),
    ),
    client.$count(
      tables.lessons,
      matching.lessons({
        chapters: {
          chapter: {
            courses: {
              course: {
                academyCourse: { originalId: { isNull: true } },
                archivedAt: { isNull: true },
                organizationId,
              },
            },
          },
        },
        id: { ne: id },
      }),
    ),
  ]);

  return drafts + lessons === 0;
}
