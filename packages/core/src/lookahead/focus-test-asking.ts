import "server-only";
import { prisma } from "@zoonk/db";
import { readFocusTestAsking } from "../learner/placement/focus-test-summary";

/** Workflow bridge: goalId must come from the request's authorized goal access. */
export async function isGoalFocusTestAsking(goalId: string): Promise<boolean> {
  const goal = await prisma.goal.findUnique({
    select: { details: true, kind: true },
    where: { id: goalId },
  });

  return goal?.kind === "exam" && readFocusTestAsking(goal);
}
