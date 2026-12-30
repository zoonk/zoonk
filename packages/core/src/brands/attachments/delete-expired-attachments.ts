import "server-only";
import { db, matching, sql, tables } from "@zoonk/db";
import { deleteAttachmentFiles } from "./_utils/delete-attachment-files";

/**
 * Pictures nothing took, those of changes turned down, and those a lesson already has a copy of. One
 * in a lesson the team is still making stays for as long as that takes.
 */
export async function deleteExpiredAttachments(): Promise<number> {
  const expired = await db
    .delete(tables.brandAttachments)
    .where(
      matching.brandAttachments({
        RAW: (row) => sql`NOT EXISTS (
          SELECT 1 FROM ${tables.brandLessonDrafts} making
          WHERE making.organization_id = ${row.organizationId}
            AND making.draft::text LIKE '%' || ${row.id}::text || '%'
        )`,
        batchId: { isNull: true },
        expiresAt: { lte: new Date() },
      }),
    )
    .returning();

  await deleteAttachmentFiles(expired);
  return expired.length;
}
