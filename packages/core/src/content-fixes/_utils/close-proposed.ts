import "server-only";
import { type Filter, db, matching, tables } from "@zoonk/db";
import { releaseAttachments } from "../../brands/attachments/_utils/hold-attachments";
import { type FixScope, ofScope } from "./fix-scope";

/**
 * Ends the fixes in `where` that still wait for review, without changing any content, and drops
 * the approval challenge they held. Only a proposed fix changes, so a repeat, or a race with an
 * approval, ends each fix once. Returns how many it ended.
 */
export async function closeProposed({
  scope,
  status,
  userId,
  where,
}: {
  scope: FixScope;
  status: "rejected" | "withdrawn";
  userId: string;
  where: Filter<"contentFixes">;
}): Promise<number> {
  const closed = await db
    .update(tables.contentFixes)
    .set({
      approvalChallenge: null,
      approvalExpiresAt: null,
      decidedAt: new Date(),
      deciderId: userId,
      status,
    })
    .where(matching.contentFixes({ AND: [where, { ...ofScope(scope), status: "proposed" }] }))
    .returning({ batchId: tables.contentFixes.batchId });

  await releaseAttachments([...new Set(closed.map(({ batchId }) => batchId))]);
  return closed.length;
}
