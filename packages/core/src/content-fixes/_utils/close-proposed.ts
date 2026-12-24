import "server-only";
import { type Filter, prisma } from "@zoonk/db";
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
  where: Filter<"ContentFix">;
}): Promise<number> {
  return prisma.orm.public.ContentFix.where(ofScope(scope))
    .where({ status: "proposed" })
    .where(where)
    .updateAndCount({
      approvalChallenge: null,
      approvalExpiresAt: null,
      decidedAt: new Date(),
      deciderId: userId,
      status,
    });
}
