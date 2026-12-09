import { type PathGoalCreateInput } from "@zoonk/core/goals/goal-path-contract";
import { type UnderstoodGoalView } from "@zoonk/core/view-models/onboarding/onboarding-contract";

export type UnderstandingDraft = {
  callsRequirePlus: boolean;
  goals: UnderstoodGoalView[];
  lockedGoals: UnderstoodGoalView[];
  timeZone: string;
};

export function toUnderstandingDraft({
  activeGoalsLeft,
  timeZone,
  understanding: { goals },
}: {
  activeGoalsLeft: number | null;
  timeZone: string;
  understanding: { goals: UnderstoodGoalView[] };
}): UnderstandingDraft {
  const allowed = activeGoalsLeft ?? goals.length;

  return {
    callsRequirePlus: activeGoalsLeft !== null,
    goals: goals.slice(0, allowed),
    lockedGoals: goals.slice(allowed),
    timeZone,
  };
}

/** Only an exam has a date; time said for the goal isn't part of it. */
function toGoalInput({
  draft: { dailyMinutes: _dailyMinutes, targetDate, ...goal },
}: UnderstoodGoalView): PathGoalCreateInput["goals"][number] {
  return goal.kind === "exam" ? { ...goal, targetDate } : goal;
}

/** In the draft's zone, which counted the learner's today for the card's dates. */
export function toGoalCreateInput(draft: UnderstandingDraft): PathGoalCreateInput {
  return { goals: draft.goals.map((goal) => toGoalInput(goal)), timeZone: draft.timeZone };
}
