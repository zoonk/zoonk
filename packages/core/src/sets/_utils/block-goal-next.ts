import "server-only";
import { prisma } from "@zoonk/db";
import { type GoalNext } from "../set-contract";
import { loadGoalNext } from "./load-goal-next";

/**
 * What comes next in the goal a block belongs to, for the completion that just finished it. Null
 * for a block outside a goal, or a goal that isn't active.
 */
export async function loadBlockGoalNext({
  blockId,
  timeZone,
}: {
  blockId: string;
  timeZone: string;
}): Promise<GoalNext | null> {
  const block = await prisma.studySessionBlock.findUnique({
    select: { session: { select: { goal: true } } },
    where: { id: blockId },
  });

  const goal = block?.session.goal;

  return goal?.status === "active" ? loadGoalNext({ goal, now: new Date(), timeZone }) : null;
}
