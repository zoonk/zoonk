import "server-only";
import { prisma } from "@zoonk/db";
import { settleFocusTestAfterSession } from "../learner/placement/_utils/settle-focus-test";

export async function settleSessionPlan(session: {
  goalId: string;
  rebalance?: boolean;
  sessionId: string;
  timeZone: string;
  userId: string;
}): Promise<void> {
  const goal = await prisma.goal.findFirst({
    where: { id: session.goalId, userId: session.userId },
  });

  if (goal?.status !== "active") {
    return;
  }

  await settleFocusTestAfterSession(session);
}
