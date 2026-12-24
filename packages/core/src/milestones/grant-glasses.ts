import "server-only";
import { type BuddyGlasses, type TransactionClient } from "@zoonk/db";

export async function grantGlasses(
  tx: TransactionClient,
  { glasses, userId }: { glasses: Exclude<BuddyGlasses, "round">; userId: string },
) {
  const count = await tx.orm.public.Milestone.createAndCount(
    [{ key: glasses, kind: "glasses", userId }],
    { onConflict: "skip" },
  );

  return count ? glasses : null;
}
