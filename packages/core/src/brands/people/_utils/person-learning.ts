import { prisma } from "@zoonk/db";
import { goalsSeenBy } from "../../_utils/team-only";

export type PersonLearning = { done: number; id: string; title: string; total: number };

/** How far they are in each thing they learn with the company, never what they know. */
export async function listLearning({
  organizationId,
  seesTeam = true,
  userId,
}: {
  organizationId: string;
  seesTeam?: boolean;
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
    where: { organizationId, userId, ...goalsSeenBy({ seesTeam }) },
  });

  return goals.map(({ displayName, id, plan }) => {
    const items = plan?.items ?? [];

    return {
      done: items.filter((item) => item.status !== "todo").length,
      id,
      title: displayName,
      total: items.length,
    };
  });
}
