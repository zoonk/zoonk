import { type TransactionClient } from "@zoonk/db";

export async function setActiveGoal(
  tx: TransactionClient,
  {
    activeGoalId,
    organizationId,
    userId,
  }: { activeGoalId: string; organizationId?: string | null; userId: string },
): Promise<boolean> {
  if (organizationId) {
    const organizationUser = { organizationId, userId };

    const current = await tx.orm.public.BrandPerson.where(organizationUser)
      .select("currentGoalId")
      .first();

    if (current?.currentGoalId === activeGoalId) {
      return false;
    }

    await tx.orm.public.BrandPerson.upsert({
      conflictOn: ["organizationId", "userId"],
      create: { ...organizationUser, currentGoalId: activeGoalId },
      update: { currentGoalId: activeGoalId },
    });

    return true;
  }

  const current = await tx.orm.public.UserLearningProfile.where({ userId }).first();

  if (current?.activeGoalId === activeGoalId) {
    return false;
  }

  await tx.orm.public.UserLearningProfile.upsert({
    conflictOn: ["userId"],
    create: { activeGoalId, userId },
    update: { activeGoalId },
  });

  return true;
}
