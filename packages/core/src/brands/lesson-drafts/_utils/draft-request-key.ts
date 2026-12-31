import "server-only";
import { type TransactionClient, sql } from "@zoonk/db";

/**
 * Names a press that publishes a draft by what the draft said then: the same press sent twice is one
 * publish, and one made after another save is another.
 */
export function toDraftRequestKey({ id, updatedAt }: { id: string; updatedAt: Date }): string {
  return `${id}:${String(updatedAt.getTime())}`;
}

/**
 * Deletes the draft these fixes put live, as they go live. One a colleague wrote in since the press
 * says something newer, so it stays: as changes to a lesson that was live already, or, answering
 * `newer`, as a lesson of its own, which would put the same one on the page twice.
 */
export async function clearPublishedDraft(
  tx: TransactionClient,
  fixIds: readonly string[],
): Promise<"cleared" | "newer"> {
  const ids = sql.param([...fixIds]);

  // A tool names its own requests, so a key counts only for a draft of the company the fix is for.
  await tx.execute(sql`
    DELETE FROM brand_lesson_drafts making
    USING content_fixes fix
    WHERE fix.id = ANY(${ids}::uuid[])
      AND fix.organization_id = making.organization_id
      AND fix.request_key = making.id::text || ':' ||
        round(extract(epoch FROM making.updated_at) * 1000)::bigint
  `);

  const { rows } = await tx.execute<{ id: string }>(sql`
    SELECT making.id FROM brand_lesson_drafts making
    JOIN content_fixes fix ON fix.organization_id = making.organization_id
      AND starts_with(fix.request_key, making.id::text || ':')
    WHERE fix.id = ANY(${ids}::uuid[]) AND making.lesson_id IS NULL
    LIMIT 1
  `);

  return rows.length > 0 ? "newer" : "cleared";
}
