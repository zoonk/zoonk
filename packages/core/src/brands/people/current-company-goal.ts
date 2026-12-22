import "server-only";
import { type TransactionClient } from "@zoonk/db";

/**
 * The goal a person is on at one company's site. Starting there never moves the goal they're on at
 * zoonk.com, so it's kept on their tie to the company.
 */
export async function setCurrentCompanyGoal(
  tx: TransactionClient,
  { goalId, organizationId, userId }: { goalId: string; organizationId: string; userId: string },
): Promise<void> {
  await tx.brandPerson.upsert({
    create: { currentGoalId: goalId, organizationId, userId },
    update: { currentGoalId: goalId },
    where: { organizationUser: { organizationId, userId } },
  });
}
