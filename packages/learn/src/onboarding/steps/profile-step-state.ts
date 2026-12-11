import { useState } from "react";
import { type FlowState } from "../_utils/answered-step";
import { getProfileProgress } from "../_utils/setup-progress";

export type ProfileStepState = {
  onConditions: (picks: string[]) => void;
  precheck: readonly string[];
  progress: ReturnType<typeof getProfileProgress>;
};

/** The conditions' picks stay in this run's state only, to check rows on the supports screen next. */
export function useProfileStepState(state: FlowState): ProfileStepState {
  const [conditionPicks, setConditionPicks] = useState<string[]>([]);

  return {
    onConditions: setConditionPicks,
    precheck:
      state.current === "learningSupport" && state.history.at(-1) === "conditions"
        ? conditionPicks
        : [],
    progress: getProfileProgress(state),
  };
}
