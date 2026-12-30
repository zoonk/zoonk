import "server-only";
import { db, matching, tables } from "@zoonk/db";
import { deleteAttachmentFiles } from "./_utils/delete-attachment-files";

/** Pictures nothing took, those of changes turned down, and those a lesson already has a copy of. */
export async function deleteExpiredAttachments(): Promise<number> {
  const expired = await db
    .delete(tables.brandAttachments)
    .where(matching.brandAttachments({ batchId: { isNull: true }, expiresAt: { lt: new Date() } }))
    .returning();

  await deleteAttachmentFiles(expired);
  return expired.length;
}
