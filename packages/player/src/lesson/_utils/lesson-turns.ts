import { type LessonPlayerState, getCurrentStep } from "../lesson-player-state";
import { awaitsDrawnPlay } from "./drawn-steps";
import { goBack } from "./lesson-back";
import { leaveMap } from "./lesson-end";
import { advance, continueReading } from "./lesson-flow";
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

export function navigate(state: LessonPlayerState, direction: "next" | "prev"): LessonPlayerState {
  return direction === "prev" ? goBack(state) : continueFrom(state);
}
