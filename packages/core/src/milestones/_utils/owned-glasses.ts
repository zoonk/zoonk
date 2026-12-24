import "server-only";
import { BuddyGlasses, param, preparedRead, prisma } from "@zoonk/db";

const readGlassesMilestones = preparedRead({ userId: param.uuid }, (values) =>
  prisma.orm.public.Milestone.where({ kind: "glasses", userId: values.userId })
    .select("key")
    .prepared.all(),
);

export async function listAvailableGlasses(userId: string): Promise<BuddyGlasses[]> {
  const milestones = await readGlassesMilestones({ userId });

  const earned = new Set(milestones.map(({ key }) => key));

  return Object.values(BuddyGlasses).filter(
    (glasses) => glasses === "round" || earned.has(glasses),
  );
}
