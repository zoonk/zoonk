import "server-only";
import {
  type GoalTutorLookUpRequest,
  type GoalTutorLookUpResult,
} from "@zoonk/ai/tasks/tutor/goal-tutor-lookup";
import { type PlanLookUp } from "@zoonk/ai/tasks/tutor/goal-tutor-lookup-plan";
import { type Goal } from "@zoonk/db";
import { readFinishedMockCount } from "../../../learner/facts/finished-mocks";
import { getGoalPath } from "../../../plans/get-goal-plan";
import { type PlanPathView } from "../../../plans/plan-path-view-contract";
import { type LinkScope, toChallengeLink } from "../plan-day-context";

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
      date: null,
      kind: "challenge" as const,
      link: toChallengeLink({ id: checkpoint.planItemId, kind: "boss" }),
      locked: checkpoint.locked,
      phase: toChallengePhase(phase),
      when: "queued" as const,
    }));

  const done = {
    challenges: checkpoints.filter(({ checkpoint }) => checkpoint.state === "done").length,
    mocks: await readFinishedMockCount(goal.userId, goal.id),
    weekly: 0,
  };

  const ahead = challenges;

  if (ahead.length === 0 && done.challenges + done.mocks + done.weekly === 0) {
    return { status: "notFound", what };
  }

  return { challenges: ahead, done, more: 0, status: "found", what };
}

export function lookUpPlanData({
  goal,
  what,
}: Pick<GoalTutorLookUpRequest, "area" | "query"> & {
  goal: Goal;
  linkScope: LinkScope;
  what: PlanLookUp;
}): Promise<GoalTutorLookUpResult> {
  return what === "challenges"
    ? lookUpChallenges(goal)
    : Promise.resolve({ status: "notFound", what });
}
