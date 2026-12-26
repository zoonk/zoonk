import "server-only";
import { type TransactionClient, matching, tables } from "@zoonk/db";
import { getLessonGenerationStates } from "../../library/generation/lesson-generation-state";

/**
 * Lessons of one of Zoonk's courses that this company asked for and that couldn't be written. One that failed for somebody
 * else is asked for when its people get there, like any other.
 */
export async function findStuck(
  db: TransactionClient,
  { lessonIds, organizationId }: { lessonIds: readonly string[]; organizationId: string },
): Promise<Set<string>> {
  const states = await getLessonGenerationStates(lessonIds, db);
  const failed = lessonIds.filter((id) => states.get(id)?.status === "failed");

  const asked =
    failed.length === 0
      ? []
      : await db
          .selectDistinct({ lessonId: tables.brandHolds.lessonId })
          .from(tables.brandHolds)
          .where(matching.brandHolds({ lessonId: { in: [...failed] }, organizationId }));

  return new Set(asked.flatMap(({ lessonId }) => lessonId ?? []));
}
