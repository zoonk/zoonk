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

    const current = await tx.brandPerson.findUnique({
      select: { currentGoalId: true },
      where: { organizationUser },
    });

    if (current?.currentGoalId === activeGoalId) {
      return false;
    }

    await tx.brandPerson.upsert({
      create: { ...organizationUser, currentGoalId: activeGoalId },
      update: { currentGoalId: activeGoalId },
      where: { organizationUser },
    });

    return true;
  }

  const current = await tx.userLearningProfile.findUnique({ where: { userId } });

  if (current?.activeGoalId === activeGoalId) {
    return false;
  }

  await tx.userLearningProfile.upsert({
    create: { activeGoalId, userId },
    update: { activeGoalId },
    where: { userId },
  });

  return true;
}
