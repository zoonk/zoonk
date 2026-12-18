import { runSituation } from "@zoonk/core/library/simulations/situation-run";
import { type QuestionAction } from "@zoonk/learn/_components/question-actions";
import { type LessonPlayerState } from "../../lesson-player-state";
import { type PlayableLibraryStep } from "../../lesson-player-types";
import { answerChoices, isSimulationStep } from "./simulation-progress";

type SimulationAction = {
  action: "check" | "continue";
  busy: boolean;
  disabled: boolean;
  label: QuestionAction;
};

/** Whether the run screen still decides: its confirmed moves haven't ended the run yet. */
export function isRunDeciding(state: LessonPlayerState, step: PlayableLibraryStep): boolean {
  if (!isSimulationStep(step) || step.content.screen.kind !== "run") {
    return false;
  }

  const played = answerChoices(state.answers[step.id]).slice(0, state.revealed[step.id] ?? 0);
  return runSituation(step.content.situation, played).status !== "ended";
}

/**
 * The bar's action on a situation screen: the run confirms each move, then goes on from its
 * consequence; the way back keeps the new run; a rule saves; only the twist is checked.
 */
export function getSimulationAction(
  state: LessonPlayerState,
  step: PlayableLibraryStep,
): SimulationAction | null {
  if (!isSimulationStep(step)) {
    return null;
  }

  switch (step.content.screen.kind) {
    case "run": {
      const deciding = isRunDeciding(state, step);
      const confirmed = state.revealed[step.id] ?? 0;
      const pending = answerChoices(state.answers[step.id]).length > confirmed;

      return deciding
        ? { action: "continue", busy: false, disabled: !pending, label: "confirm" }
        : { action: "continue", busy: false, disabled: false, label: "continue" };
    }
    case "wayBack":
      return { action: "continue", busy: false, disabled: false, label: "keepThisOne" };
    case "rule":
      return { action: "continue", busy: false, disabled: false, label: "saveRule" };
    case "twist":
      return { action: "check", busy: false, disabled: !state.answers[step.id], label: "check" };
    default:
      return step.content.screen satisfies never;
  }
}
