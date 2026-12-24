import "server-only";
import { BuddyGlasses, prisma } from "@zoonk/db";

export async function listAvailableGlasses(userId: string): Promise<BuddyGlasses[]> {
  const milestones = await prisma.orm.public.Milestone.where({ kind: "glasses", userId })
    .select("key")
    .all();

  const earned = new Set(milestones.map(({ key }) => key));

  return Object.values(BuddyGlasses).filter(
    (glasses) => glasses === "round" || earned.has(glasses),
  );
}
