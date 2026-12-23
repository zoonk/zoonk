import "server-only";
import { type Goal, type Plan, type TransactionClient } from "@zoonk/db";
import { type FollowUp } from "../../../follow-ups/follow-up-contract";
import { parsePlanGraph } from "../../../plans/path/plan-state";
import { readCourseProbes } from "./course-placement-bank";

/**
 * A write that changes whether or where placement starts writes its questions again once the plan
 * has skills; before that, the goal's build prepares them.
 */
export async function getPlacementPreparation({
  goal,
  plan,
  tx,
}: {
  goal: Goal;
  plan: Plan | null;
  tx: TransactionClient;
}): Promise<FollowUp[]> {
  const graph = parsePlanGraph(plan?.graph);

  if (!plan || graph.skills.length === 0 || graph.courseOutline?.instrument) {
    return [];
  }

  await tx.plan.update({ data: { placementPreparedAt: null }, where: { id: plan.id } });

  const topics = goal.kind === "learn" ? await readCourseProbes(goal, tx) : null;

  return [
    {
      input: {
        goalId: goal.id,
        ...(topics && { skillIds: topics.ids }),
        waitsForNotice: goal.kind === "exam",
      },
      kind: "preparePlacementItems",
    },
  ];
}
