import { runSituation } from "@zoonk/core/library/simulations/situation-run";
import { type QuestionAction } from "@zoonk/learn/_components/question-actions";
import { type LessonPlayerState } from "../../lesson-player-state";
import { type PlayableLibraryStep } from "../../lesson-player-types";
import { answerChoices, carriedIn, isSimulationStep } from "./simulation-progress";

type SimulationAction = {
  action: "check" | "continue";
  busy: boolean;
  disabled: boolean;
  label: QuestionAction;
};

export function isRunDeciding(state: LessonPlayerState, step: PlayableLibraryStep): boolean {
  if (!isSimulationStep(step) || step.content.screen.kind !== "run") {
    return false;
  }

  const { situation } = step.content;
  const played = answerChoices(state.answers[step.id]).slice(0, state.revealed[step.id] ?? 0);
  const carried = carriedIn(state.situationContexts, situation);

  return runSituation(situation, played, carried).status !== "ended";
}

/** Only the twist is checked: a situation's other screens never count. */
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
        ? { action: "continue", busy: false, disabled: !pending, label: "seeResult" }
        : { action: "continue", busy: false, disabled: false, label: "continue" };
    }
    case "wayBack": {
      const edited = answerChoices(state.answers[step.id]).length > 0;

      return {
        action: "continue",
        busy: false,
        disabled: false,
        label: edited ? "keepThisOne" : "continue",
      };
    }
    case "rule":
      return { action: "continue", busy: false, disabled: false, label: "saveRule" };
    case "twist":
      return { action: "check", busy: false, disabled: !state.answers[step.id], label: "check" };
    default:
      return step.content.screen satisfies never;
  }
}
