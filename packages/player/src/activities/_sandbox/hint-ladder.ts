import { type ActivityHint } from "@zoonk/core/library/activities/hints/activity-hint-contract";
import { type ActivityHintOutcome } from "../../lesson/lesson-player-types";

type Ladder = {
  failed: boolean;
  hint: ActivityHint | null;
  previous?: string;
  solution: boolean;
  written: number;
};

export const initialHints: Ladder = { failed: false, hint: null, solution: false, written: 0 };

export function nextHints({
  state,
  result,
  stale,
}: {
  state: Ladder;
  result: ActivityHintOutcome;
  stale: boolean;
}): Ladder {
  if (result.status === "alreadyAsked") {
    return state;
  }

  if (result.status !== "hinted") {
    const failed = result.status === "failed";
    return { ...state, failed, hint: null, solution: !failed || state.failed };
  }

  const written = state.written + 1;

  return {
    failed: false,
    hint: stale ? null : result,
    previous: stale ? state.previous : result.text,
    solution: written === 2,
    written,
  };
}
