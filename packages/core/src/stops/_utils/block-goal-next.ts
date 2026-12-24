import "server-only";
import { prisma, related } from "@zoonk/db";
import { type GoalNext } from "../goal-next-contract";
import { loadGoalNext } from "./goal-agenda";

/**
 * The goal a block belongs to and what comes next in it, for the completion that just finished it.
 * Nothing comes next for a block outside a goal, or a goal that isn't active.
 */
export async function loadBlockGoalNext({
  blockId,
  timeZone,
}: {
  blockId: string;
  timeZone: string;
}): Promise<{ goalId: string | null; next: GoalNext | null }> {
  const block = await prisma.orm.public.StudySessionBlock.where({ id: blockId })
    .select("id")
    .include("session", (session) => session.select("id").include("goal"))
    .first();

  const goal = block && related(block.session).goal;

  return {
    goalId: goal?.id ?? null,
    next:
      goal?.status === "active" ? await loadGoalNext({ goal, now: new Date(), timeZone }) : null,
  };
}
