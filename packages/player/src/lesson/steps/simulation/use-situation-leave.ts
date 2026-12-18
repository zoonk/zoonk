"use client";

import { runSituation } from "@zoonk/core/library/simulations/situation-run";
import { type SituationChoice } from "@zoonk/core/library/steps/contract/simulation-content";
import { type SituationWorld } from "@zoonk/core/situations/contract";
import { type LessonPlayerState, getCurrentStep } from "../../lesson-player-state";
import { type SimulationStep, answerChoices, isSimulationStep } from "./simulation-progress";
import { type RuleDraft, useSituationHost } from "./situation-host";

type Host = ReturnType<typeof useSituationHost>;

function keptIn(host: Host) {
  return (world: SituationWorld | null) => {
    if (world) {
      host.keptIn(world);
    }
  };
}

function keep(host: Host, step: SimulationStep, choices: SituationChoice[]) {
  const { adapters } = host;

  if (!adapters || runSituation(step.content.situation, choices).status !== "ended") {
    return;
  }

  void adapters.saveExploration({ stepId: step.id, values: { choices } });
  void adapters.keepRun({ choices, stepId: step.id }).then(keptIn(host));
}

function saveRule(host: Host, step: SimulationStep, draft: RuleDraft | null) {
  const { screen, situation } = step.content;

  const slot = situation.ruleSlots.find(
    (item) => screen.kind === "rule" && item.id === screen.slot,
  );

  const action = slot?.actions.find((item) => item.id === draft?.action) ?? slot?.actions[0];
  const trigger = draft?.trigger ?? slot?.triggers[0]?.id;

  if (!host.adapters || !slot || !action || !trigger || draft?.skip) {
    return;
  }

  void host.adapters
    .saveRule({
      action: action.id,
      slot: slot.id,
      stepId: step.id,
      trigger,
      value: draft?.value ?? action.input.start,
    })
    .then(keptIn(host));
}

/**
 * Every way forward keeps what the learner left on a situation screen, as the main button does:
 * the run they ended on, the way back's new run ("Keep this one"), or their rule unless "Not now".
 */
export function useSituationLeave(state: LessonPlayerState): () => void {
  const host = useSituationHost();

  return () => {
    const step = getCurrentStep(state);

    if (!isSimulationStep(step) || state.phase !== "playing") {
      return;
    }

    const choices = answerChoices(state.answers[step.id]);
    const confirmed = state.revealed[step.id] ?? 0;

    switch (step.content.screen.kind) {
      case "run":
        if (choices.length > confirmed) {
          keep(host, step, choices.slice(0, confirmed + 1));
        }

        break;
      case "wayBack":
        keep(host, step, choices);
        break;
      case "rule":
        saveRule(host, step, host.ruleDraft(step.id));
        break;
      case "twist":
        break;
      default:
        step.content.screen satisfies never;
    }
  };
}
