import { prisma } from "@zoonk/db";
import { type PlanName, sharedGoals, toPlanName } from "./named-people";

export type PersonLearning = PlanName & { done: number; id: string; total: number };

/** How far they are in each thing they learn with the company, never what they know. */
export async function listLearning({
  organizationId,
  userId,
}: {
  organizationId: string;
  userId: string;
}): Promise<PersonLearning[]> {
  const goals = await prisma.goal.findMany({
    include: {
      plan: {
        include: {
          items: {
            select: { status: true },
            where: { kind: "lesson", status: { not: "skipped" } },
          },
        },
      },
    },
    orderBy: { updatedAt: "desc" },
    where: { ...sharedGoals(organizationId), userId },
  });

  return goals.map(({ id, plan, ...goal }) => {
    const items = plan?.items ?? [];

    return {
      ...toPlanName(goal),
      done: items.filter((item) => item.status !== "todo").length,
      id,
      total: items.length,
    };
  });
}
