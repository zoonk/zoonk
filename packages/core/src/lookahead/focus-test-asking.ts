import "server-only";
import { prisma } from "@zoonk/db";
import { readFocusTestAsking } from "../learner/placement/focus-test-summary";

/** Workflow bridge: goalId must come from the request's authorized goal access. */
export async function isGoalFocusTestAsking(goalId: string): Promise<boolean> {
  const goal = await prisma.orm.public.Goal.where({ id: goalId }).select("details", "kind").first();

  return goal?.kind === "exam" && readFocusTestAsking(goal);
}
