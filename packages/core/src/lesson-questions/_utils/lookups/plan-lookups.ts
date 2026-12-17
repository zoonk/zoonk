import "server-only";
import { type GoalTutorLookUpResult } from "@zoonk/ai/tasks/tutor/goal-tutor-lookup";
import { type Goal } from "@zoonk/db";
import { readFinishedMockCount } from "../../../learner/facts/finished-mocks";
import { getGoalPath } from "../../../plans/get-goal-plan";
import { toChallengeLink } from "../plan-day-context";

/** Challenge links remain valid regardless of the currently open goal. */
async function lookUpChallenges(goal: Goal): Promise<GoalTutorLookUpResult> {
  const what = "challenges";

  const result = await getGoalPath(goal.id);
  const plan = result.status === "ready" && result.plan.ready ? result.plan : null;

  if (!plan) {
    return { status: "notFound", what };
  }

  const closers = plan.stages.flatMap(({ chapters, end, number }) =>
    [...chapters.flatMap((chapter) => chapter.closers), end].flatMap((closer) =>
      closer && closer.kind !== "practice" ? [{ ...closer, stage: number }] : [],
    ),
  );

  const challenges = closers
    .filter(({ state }) => state !== "done")
    .map(({ planItemId, stage }) => ({
      link: toChallengeLink({ id: planItemId, kind: "boss" }),
      stage,
    }));

  const done = {
    challenges: closers.filter(({ state }) => state === "done").length,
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
