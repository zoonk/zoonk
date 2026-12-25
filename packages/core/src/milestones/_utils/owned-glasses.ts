import "server-only";
import { BuddyGlasses, db } from "@zoonk/db";

export async function listAvailableGlasses(userId: string): Promise<BuddyGlasses[]> {
  const milestones = await db.query.milestones.findMany({
    columns: { key: true },
    where: { kind: "glasses", userId },
  });

  const earned = new Set(milestones.map(({ key }) => key));

  return Object.values(BuddyGlasses).filter(
    (glasses) => glasses === "round" || earned.has(glasses),
  );
}
