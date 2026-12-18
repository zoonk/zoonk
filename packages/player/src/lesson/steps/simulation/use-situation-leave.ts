"use client";

import { runSituation } from "@zoonk/core/library/simulations/situation-run";
import { type SituationChoice } from "@zoonk/core/library/steps/contract/simulation-content";
import { useCallback, useEffect, useRef } from "react";
import { type LessonPlayerState, getCurrentStep } from "../../lesson-player-state";
import { type SituationAdapters } from "../../lesson-player-types";
import { type SimulationStep, answerChoices, isSimulationStep } from "./simulation-progress";
import { type RuleDraft, useSituationHost } from "./situation-host";

function keep(adapters: SituationAdapters, step: SimulationStep, choices: SituationChoice[]) {
  if (runSituation(step.content.situation, choices).status !== "ended") {
    return;
  }

  void adapters.saveExploration({ stepId: step.id, values: { choices } });
  void adapters.keepRun({ choices, stepId: step.id });
}

function saveRule(adapters: SituationAdapters, step: SimulationStep, draft: RuleDraft | null) {
  const { screen, situation } = step.content;

  const slot = situation.ruleSlots.find(
    (item) => screen.kind === "rule" && item.id === screen.slot,
  );

  const action = slot?.actions.find((item) => item.id === draft?.action) ?? slot?.actions[0];
  const trigger = draft?.trigger ?? slot?.triggers[0]?.id;

  if (!slot || !action || !trigger || draft?.skip) {
    return;
  }

  void adapters.saveRule({
    action: action.id,
    slot: slot.id,
    stepId: step.id,
    trigger,
    value: draft?.value ?? action.input.start,
  });
}

/**
 * What leaving a situation screen forward keeps, from the learner's own press: the run they ended
 * on (the default), the way back's new run ("Keep this one"), or their rule unless "Not now".
 */
export function useSituationLeave(state: LessonPlayerState): () => void {
  const { adapters, ruleDraft } = useSituationHost();
  const latest = useRef(state);

  useEffect(() => {
    latest.current = state;
  }, [state]);

  return useCallback(() => {
    const current = latest.current;
    const step = getCurrentStep(current);

    if (!adapters || !isSimulationStep(step) || current.phase !== "playing") {
      return;
    }

    const choices = answerChoices(current.answers[step.id]);
    const confirmed = current.revealed[step.id] ?? 0;

    switch (step.content.screen.kind) {
      case "run":
        if (choices.length > confirmed) {
          keep(adapters, step, choices.slice(0, confirmed + 1));
        }

        break;
      case "wayBack":
        keep(adapters, step, choices);
        break;
      case "rule":
        saveRule(adapters, step, ruleDraft(step.id));
        break;
      case "twist":
        break;
      default:
        step.content.screen satisfies never;
    }
  }, [adapters, ruleDraft]);
}
