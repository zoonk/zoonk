import "server-only";
import { type BuddyGlasses, type TransactionClient, tables } from "@zoonk/db";

export async function grantGlasses(
  tx: TransactionClient,
  { glasses, userId }: { glasses: Exclude<BuddyGlasses, "round">; userId: string },
) {
  const { rowCount } = await tx
    .insert(tables.milestones)
    .values({ key: glasses, kind: "glasses", userId })
    .onConflictDoNothing();

  const count = rowCount ?? 0;

  return count ? glasses : null;
}
