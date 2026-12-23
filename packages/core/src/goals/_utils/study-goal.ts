import "server-only";
import { prisma } from "@zoonk/db";

export async function hasStudyGoal(userId: string, organizationId?: string): Promise<boolean> {
  const goal = await prisma.goal.findFirst({
    select: { id: true },
    where: { kind: { not: "explain" }, organizationId, status: { not: "archived" }, userId },
  });

  return goal !== null;
}
