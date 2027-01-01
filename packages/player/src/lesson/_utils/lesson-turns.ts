import { type LessonPlayerState, getCurrentStep } from "../lesson-player-state";
import { awaitsDrawnPlay } from "./drawn-steps";
import { goBack } from "./lesson-back";
import { leaveMap } from "./lesson-end";
import { advance, continueReading, showPosition } from "./lesson-flow";
import { isReadStep } from "./lesson-steps";

export function continueFrom(state: LessonPlayerState): LessonPlayerState {
  const step = getCurrentStep(state);

  if (state.phase === "feedback") {
    return advance(state);
  }

  if (state.phase === "map") {
    return leaveMap(state);
  }

  if (state.phase === "playing" && step && isReadStep(step) && !awaitsDrawnPlay(state, step)) {
    return continueReading(state);
  }

  return state;
}

export function leaveMiss(state: LessonPlayerState): LessonPlayerState {
  return state.missedTry ? { ...state, missedTry: null } : state;
}

function pickScreen(state: LessonPlayerState, stepId: string): LessonPlayerState {
  const position = state.queue.indexOf(stepId);
  const isHere = position === state.position;
  const canTurn = state.phase === "playing" || state.phase === "feedback";

  return position === -1 || isHere || !canTurn ? state : showPosition(state, position);
}

export function navigate(
  state: LessonPlayerState,
  to: { direction: "next" | "prev" } | { stepId: string },
): LessonPlayerState {
  if ("stepId" in to) {
    return pickScreen(state, to.stepId);
  }

  return to.direction === "prev" ? goBack(state) : continueFrom(state);
}
