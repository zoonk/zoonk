"use client";

import { runSituation } from "@zoonk/core/library/simulations/situation-run";
import { type SituationChoice } from "@zoonk/core/library/steps/contract/simulation-content";
import { type SituationWorld } from "@zoonk/core/situations/contract";
import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { useLessonPlayerConfig } from "../../lesson-player-context";
import { type LessonPlayerState, getCurrentStep } from "../../lesson-player-state";
import {
  type Carried,
  type SimulationStep,
  answerChoices,
  carriedIn,
  getShownWayBack,
  isKeptDecision,
  isSimulationStep,
  learnerRun,
} from "./simulation-progress";
import { canKeep, currentWorld, ruleDraftFor, useSituationHost } from "./situation-host";

type Host = ReturnType<typeof useSituationHost>;

function keptIn(host: Host) {
  return (world: SituationWorld | null) => {
    if (world) {
      host.keptIn(world);
    }
  };
}

function keep({
  carried,
  choices,
  host,
  step,
}: {
  carried: Carried;
  choices: SituationChoice[];
  host: Host;
  step: SimulationStep;
}) {
  const { adapters } = host;

  if (!adapters || runSituation(step.content.situation, choices, carried).status !== "ended") {
    return;
  }

  void adapters.saveExploration({ stepId: step.id, values: { choices } });
  void adapters.keepRun({ choices, stepId: step.id }).then(keptIn(host));
}

function saveRule(host: Host, step: SimulationStep, failed: () => void) {
  const { screen, situation } = step.content;

  const slot = situation.ruleSlots.find(
    (item) => screen.kind === "rule" && item.id === screen.slot,
  );

  const draft = ruleDraftFor(host, step, slot);
  const action = slot?.actions.find((item) => item.id === draft.action) ?? slot?.actions[0];

  if (!host.adapters || !canKeep(host, situation) || !slot || !action || draft.skip) {
    return;
  }

  void host.adapters
    .saveRule({
      action: action.id,
      slot: slot.id,
      stepId: step.id,
      trigger: draft.trigger,
      value: draft.value,
    })
    .catch(() => null)
    .then((world) => (world ? host.keptIn(world) : failed()));
}

/**
 * Every way forward keeps what the learner left on a situation screen, as the main button does:
 * the run they ended on unless it's the decision the world already kept, the way back as it shows,
 * or their rule unless "Not now".
 */
export function useSituationLeave(state: LessonPlayerState): () => void {
  const host = useSituationHost();
  const { lesson } = useLessonPlayerConfig();
  const failed = useChangeSaveFailed();

  return () => {
    const step = getCurrentStep(state);

    if (!isSimulationStep(step) || state.phase !== "playing") {
      return;
    }

    const { situation } = step.content;
    const carried = carriedIn(state.situationContexts, situation);
    const choices = answerChoices(state.answers[step.id]);
    const confirmed = state.revealed[step.id] ?? 0;

    switch (step.content.screen.kind) {
      case "run": {
        const played = choices.slice(0, confirmed + 1);
        const world = currentWorld(host, situation);
        const kept = world?.decisions.find((item) => item.lessonId === lesson.id)?.choices;

        if (choices.length > confirmed && !isKeptDecision({ kept, played, situation })) {
          keep({ carried, choices: played, host, step });
        }

        break;
      }
      case "wayBack": {
        const saved = host.saved[step.id];

        const back = getShownWayBack({
          answer: state.answers[step.id],
          before: learnerRun({
            answers: state.answers,
            carried,
            revealed: state.revealed,
            saved: host.saved,
            situation,
            steps: Object.values(state.steps),
          }),
          carried,
          saved,
          situation,
        });

        if (back?.now && (choices.length > 0 || saved)) {
          keep({ carried, choices: back.nowChoices, host, step });
        }

        break;
      }
      case "rule":
        saveRule(host, step, failed);
        break;
      case "twist":
        break;
      default:
        step.content.screen satisfies never;
    }
  };
}
