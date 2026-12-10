import "server-only";
import { BuddyGlasses, prisma } from "@zoonk/db";

export async function listAvailableGlasses(userId: string): Promise<BuddyGlasses[]> {
  const milestones = await prisma.milestone.findMany({
    select: { key: true },
    where: { kind: "glasses", userId },
  });

  const earned = new Set(milestones.map(({ key }) => key));

  return Object.values(BuddyGlasses).filter(
    (glasses) => glasses === "round" || earned.has(glasses),
  );
}
