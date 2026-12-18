import { type LessonPlayerState, getCurrentStep } from "../lesson-player-state";
import { getChallengeScreenIn, getEndingScreen } from "./challenge-progress";

/** A case opened partway, never by the learner's own Check, shows its screen still and silent. */
export function isCaseUnderway(state: LessonPlayerState, id: string): boolean {
  return state.steps[id]?.kind === "challenge" && (state.revealed[id] ?? 0) > 1;
}

export function openChallengeEnding(state: LessonPlayerState, stepId: string): LessonPlayerState {
  const answer = state.answers[stepId];
  const picks = answer?.kind === "challenge" ? answer.choiceIds.length : 0;

  return {
    ...state,
    challengeBack: 0,
    revealed: { ...state.revealed, [stepId]: getEndingScreen(picks) },
  };
}

/**
 * Continue inside a case: forward over screens Back showed (never checking again), Start, Check to
 * see what the pick caused, and on to the next decision. The last result's Continue is the check.
 */
export function continueChallenge(state: LessonPlayerState): LessonPlayerState {
  const step = getCurrentStep(state);

  if (step?.kind !== "challenge") {
    return state;
  }

  if (state.challengeBack > 0) {
    return { ...state, challengeBack: state.challengeBack - 1 };
  }

  if (state.phase !== "playing") {
    return state;
  }

  const screen = getChallengeScreenIn(state, step);
  const reached = state.revealed[step.id] ?? 0;

  const moves =
    screen.stage === "intro" ||
    (screen.stage === "decide" && screen.pendingChoiceId !== null) ||
    (screen.stage === "result" && !screen.isLast);

  if (!moves) {
    return state;
  }

  return {
    ...state,
    revealed: { ...state.revealed, [step.id]: reached + 1 },
    reviewing: screen.stage === "decide" ? false : state.reviewing,
  };
}

/** Back inside a case shows its screen before, read-only; from its intro, Back leaves the case. */
export function goBackInChallenge(state: LessonPlayerState): LessonPlayerState | null {
  const step = getCurrentStep(state);
  const canStep = state.phase === "playing" || state.phase === "feedback";

  if (step?.kind !== "challenge" || !canStep) {
    return null;
  }

  const reached = state.revealed[step.id] ?? 0;

  if (state.challengeBack >= reached) {
    return null;
  }

  return { ...state, challengeBack: state.challengeBack + 1, missedTry: null, reviewing: true };
}
