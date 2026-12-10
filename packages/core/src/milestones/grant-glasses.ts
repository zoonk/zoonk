import "server-only";
import { type BuddyGlasses, type TransactionClient } from "@zoonk/db";

export async function grantGlasses(
  tx: TransactionClient,
  { glasses, userId }: { glasses: Exclude<BuddyGlasses, "round">; userId: string },
) {
  const { count } = await tx.milestone.createMany({
    data: { key: glasses, kind: "glasses", userId },
    skipDuplicates: true,
  });

  return count ? glasses : null;
}
