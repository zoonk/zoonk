import { type SituationRunResult } from "../../library/simulations/situation-run";
import {
  type Situation,
  type SituationChoice,
} from "../../library/steps/contract/simulation-content";
import { type SituationWorld, type SituationWorldDecision } from "../contract";
import { type SituationStep } from "./situation-world-rows";

type Ended = Extract<SituationRunResult, { status: "ended" }>;

const MAX_WORLD_DECISIONS = 50;

function carriedValues(situation: Situation, run: Ended): SituationWorld["values"] {
  return situation.quantities.flatMap((quantity) =>
    quantity.carry
      ? [
          {
            label: quantity.label,
            quantity: quantity.id,
            unit: quantity.unit,
            value: run.state.values[quantity.id] ?? quantity.start,
          },
        ]
      : [],
  );
}

function pendingRecords(situation: Situation, run: Ended): SituationWorld["pending"] {
  return run.state.pending.flatMap((item) => {
    const record = situation.records.find((entry) => entry.id === item.record);
    const unit = situation.quantities.find((quantity) => quantity.id === record?.target)?.unit;
    return record && unit ? [{ ...item, label: record.label, unit }] : [];
  });
}

/** The first move the situation names as a decision, else the first move played. */
function decisionFor(
  step: SituationStep,
  choices: readonly SituationChoice[],
): SituationWorldDecision {
  const { situation } = step;

  const played = choices.map((choice) => {
    const beat = situation.beats.find((item) => item.id === choice.beat);
    return { beat, move: beat?.moves.find((item) => item.id === choice.move) };
  });

  const named = played.find((item) => item.move?.decision) ?? played[0];

  return {
    choices: [...choices],
    keptAt: new Date().toISOString(),
    label: named?.move?.decision ?? named?.move?.label ?? "",
    lessonId: step.lessonId,
    lessonTitle: step.lessonTitle,
    stepId: step.stepId,
    turn: situation.turns[named?.beat?.turn ?? 0]?.label ?? "",
  };
}

/** The world after keeping a run: its carried values and pending records, the decision first. */
export function worldAfterRun({
  choices,
  run,
  step,
  world,
}: {
  choices: readonly SituationChoice[];
  run: Ended;
  step: SituationStep;
  world: SituationWorld;
}): SituationWorld {
  const others = world.decisions.filter((item) => item.lessonId !== step.lessonId);

  return {
    ...world,
    decisions: [decisionFor(step, choices), ...others].slice(0, MAX_WORLD_DECISIONS),
    pending: pendingRecords(step.situation, run),
    values: carriedValues(step.situation, run),
  };
}
