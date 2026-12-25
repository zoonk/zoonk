import { type TransactionClient, tables } from "@zoonk/db";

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

    const current = await tx.query.brandPeople.findFirst({
      columns: { currentGoalId: true },
      where: { ...organizationUser },
    });

    if (current?.currentGoalId === activeGoalId) {
      return false;
    }

    await tx
      .insert(tables.brandPeople)
      .values({ ...organizationUser, currentGoalId: activeGoalId })
      .onConflictDoUpdate({
        set: { currentGoalId: activeGoalId },
        target: [tables.brandPeople.organizationId, tables.brandPeople.userId],
      });

    return true;
  }

  const current = await tx.query.userLearningProfiles.findFirst({ where: { userId } });

  if (current?.activeGoalId === activeGoalId) {
    return false;
  }

  await tx
    .insert(tables.userLearningProfiles)
    .values({ activeGoalId, userId })
    .onConflictDoUpdate({ set: { activeGoalId }, target: tables.userLearningProfiles.userId });

  return true;
}
