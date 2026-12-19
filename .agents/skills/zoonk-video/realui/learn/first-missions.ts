import { type GoalView } from "@repo/packages/core/src/goals/goal-contract.ts";
import { toMissionStates } from "@repo/packages/core/src/onboarding-missions/_utils/mission-states.ts";
import {
  getMissionGoalKind,
  toStepTarget,
  type TargetFacts,
} from "@repo/packages/core/src/onboarding-missions/_utils/step-targets.ts";
import { type OnboardingStepKey } from "@repo/packages/core/src/onboarding-missions/catalog.ts";
import { type OnboardingMissionsView } from "@repo/packages/core/src/onboarding-missions/onboarding-missions-contract.ts";
import { type GoalNext } from "@repo/packages/core/src/stops/goal-next-contract.ts";

export function firstMissions({
  goal,
  next,
  lessonDone = false,
}: {
  goal: Pick<GoalView, "id" | "kind">;
  next: GoalNext | null;
  lessonDone?: boolean;
}): OnboardingMissionsView {
  const current = { id: goal.id, kind: goal.kind, planReady: true, planRevealed: true };
  const facts: TargetFacts = {
    current,
    goals: [current],
    hasMistakes: false,
    isGuest: false,
    profileQuestionsLeft: false,
    setupQuestionsLeft: false,
    stops: next,
  };
  const goalSteps = {
    explain: [],
    learn: ["courseGoal", "placement"],
    exam: ["examGoal"],
    language: ["languageGoal"],
  } satisfies Record<GoalView["kind"], OnboardingStepKey[]>;
  const done: OnboardingStepKey[] = ["goal", "personalize", "plan", ...goalSteps[goal.kind]];
  if (lessonDone) done.push("lesson");
  const states = toMissionStates({ missing: new Set(), record: { done, skipped: [] } });
  const missions = states.map((mission) => ({
    ...mission,
    steps: mission.steps.map((step) =>
      step.state === "open" ? { ...step, ...toStepTarget(facts, step.key) } : step,
    ),
  }));
  const own = missions.find((mission) => getMissionGoalKind(mission.key) === goal.kind);
  const ordered = [missions[0], own, ...missions.slice(1).filter((mission) => mission !== own)];
  for (const mission of ordered) {
    const step = mission?.steps.find((candidate) => "opens" in candidate);
    if (mission && step)
      return { finished: [], missions, next: { mission: mission.key, step: step.key } };
  }
  return { finished: [], missions, next: null };
}
