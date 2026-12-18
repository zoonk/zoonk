import { type CarriedWorld } from "../../library/simulations/situation-carry";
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

function decisionFor(
  step: SituationStep,
  choices: readonly SituationChoice[],
  start: CarriedWorld | undefined,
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
    start: start ? { pending: [...start.pending], values: { ...start.values } } : null,
    stepId: step.stepId,
    turn: situation.turns[named?.beat?.turn ?? 0]?.label ?? "",
  };
}

/**
 * What the situation carries replaces the world's; what it doesn't touch stays, so a later lesson
 * about something else keeps the installments an earlier one left running.
 */
export function worldAfterRun({
  choices,
  run,
  start,
  step,
  world,
}: {
  choices: readonly SituationChoice[];
  run: Ended;
  start: CarriedWorld | undefined;
  step: SituationStep;
  world: SituationWorld;
}): SituationWorld {
  const { situation } = step;
  const others = world.decisions.filter((item) => item.lessonId !== step.lessonId);
  const carried = new Set(situation.quantities.flatMap((item) => (item.carry ? [item.id] : [])));
  const records = new Set(situation.records.map((item) => item.id));

  return {
    ...world,
    decisions: [decisionFor(step, choices, start), ...others].slice(0, MAX_WORLD_DECISIONS),
    pending: [
      ...pendingRecords(situation, run),
      ...world.pending.filter((item) => !records.has(item.record)),
    ],
    title: situation.world?.title ?? world.title,
    values: [
      ...carriedValues(situation, run),
      ...world.values.filter((item) => !carried.has(item.quantity)),
    ],
  };
}
