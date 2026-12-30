import "server-only";
import { type TransactionClient, inArray, sql, tables } from "@zoonk/db";

/**
 * Names a press that publishes a draft by what the draft said then: the same press sent twice is one
 * publish, and one made after another save is another.
 */
export function toDraftRequestKey({ id, updatedAt }: { id: string; updatedAt: Date }): string {
  return `${id}:${String(updatedAt.getTime())}`;
}

/**
 * Deletes the draft these fixes put live, as they go live. One a colleague wrote in since the press
 * says something newer, so it stays.
 */
export async function clearPublishedDraft(
  tx: TransactionClient,
  fixIds: readonly string[],
): Promise<void> {
  const { brandLessonDrafts, contentFixes } = tables;

  const pressed = await tx
    .select({ key: contentFixes.requestKey })
    .from(contentFixes)
    .where(inArray(contentFixes.id, [...fixIds]));

  const keys = pressed.flatMap(({ key }) => key ?? []);

  if (keys.length > 0) {
    await tx
      .delete(brandLessonDrafts)
      .where(
        inArray(
          sql`${brandLessonDrafts.id} || ':' || (extract(epoch FROM ${brandLessonDrafts.updatedAt}) * 1000)::bigint`,
          keys,
        ),
      );
  }
}
