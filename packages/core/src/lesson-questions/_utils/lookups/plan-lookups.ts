import "server-only";
import { type GoalTutorLookUpResult } from "@zoonk/ai/tasks/tutor/goal-tutor-lookup";
import { type Goal } from "@zoonk/db";
import { readFinishedMockCount } from "../../../learner/facts/finished-mocks";
import { getGoalPath } from "../../../plans/get-goal-plan";
import { type PlanPathView } from "../../../plans/plan-path-view-contract";
import { toChallengeLink } from "../plan-day-context";

function toChallengePhase(phase: PlanPathView["phases"][number]) {
  return phase ? { index: phase.index, kind: phase.kind, name: phase.name || null } : null;
}

/** Challenge links remain valid regardless of the currently open goal. */
async function lookUpChallenges(goal: Goal): Promise<GoalTutorLookUpResult> {
  const what = "challenges";

  const result = await getGoalPath(goal.id);
  const plan = result.status === "ready" && result.plan.ready ? result.plan : null;

  if (!plan) {
    return { status: "notFound", what };
  }

  const checkpoints = plan.phases.flatMap((phase) =>
    phase.checkpoint ? [{ checkpoint: phase.checkpoint, phase }] : [],
  );

  const challenges = checkpoints
    .filter(({ checkpoint }) => checkpoint.state === "upcoming")
    .map(({ checkpoint, phase }) => ({
      link: toChallengeLink({ id: checkpoint.planItemId, kind: "boss" }),
      locked: checkpoint.locked,
      phase: toChallengePhase(phase),
    }));

  const done = {
    challenges: checkpoints.filter(({ checkpoint }) => checkpoint.state === "done").length,
    mocks: await readFinishedMockCount(goal.userId, goal.id),
  };

  if (challenges.length === 0 && done.challenges + done.mocks === 0) {
    return { status: "notFound", what };
  }

  return { challenges, done, status: "found", what };
}

export function lookUpPlanData({ goal }: { goal: Goal }): Promise<GoalTutorLookUpResult> {
  return lookUpChallenges(goal);
}
