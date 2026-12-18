import { type CarriedWorld, carriedContext } from "../../library/simulations/situation-carry";
import { type SituationRunResult, runSituation } from "../../library/simulations/situation-run";
import {
  type Situation,
  type SituationChoice,
} from "../../library/steps/contract/simulation-content";
import {
  type SituationWorld,
  type SituationWorldDecision,
  type SituationWorldDroppedLesson,
  worldCarry,
} from "../contract";
import { type SituationStep } from "./situation-world-rows";

type Ended = Extract<SituationRunResult, { status: "ended" }>;
type Carried = Pick<SituationWorld, "pending" | "title" | "values">;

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

function recordLabel(situation: Situation, record: string) {
  const found = situation.records.find((entry) => entry.id === record);
  const unit = situation.quantities.find((quantity) => quantity.id === found?.target)?.unit;
  return found && unit ? { label: found.label, unit } : null;
}

function pendingRecords(situation: Situation, run: Ended): SituationWorld["pending"] {
  return run.state.pending.flatMap((item) => {
    const label = recordLabel(situation, item.record);
    return label ? [{ ...item, ...label }] : [];
  });
}

function storedStart(start: CarriedWorld): NonNullable<SituationWorldDecision["start"]> {
  return { pending: start.pending.map((item) => ({ ...item })), values: { ...start.values } };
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
    start: start ? storedStart(start) : null,
    stepId: step.stepId,
    turn: situation.turns[named?.beat?.turn ?? 0]?.label ?? "",
  };
}

/**
 * What the situation carries replaces the world's; what it doesn't touch stays, so a later lesson
 * about something else keeps the installments an earlier one left running.
 */
function afterRun(world: Carried, situation: Situation, run: Ended): Carried {
  const carried = new Set(situation.quantities.flatMap((item) => (item.carry ? [item.id] : [])));
  const records = new Set(situation.records.map((item) => item.id));

  return {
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

/** A stored start keeps only numbers; their labels come from the world or the situations that carry them. */
function labeledStart(
  start: CarriedWorld | undefined,
  world: SituationWorld,
  situations: readonly Situation[],
): Carried {
  const values = Object.entries(start?.values ?? {}).flatMap(([quantity, value]) => {
    const known =
      world.values.find((item) => item.quantity === quantity) ??
      situations.flatMap((situation) => situation.quantities).find((item) => item.id === quantity);

    return known ? [{ label: known.label, quantity, unit: known.unit, value }] : [];
  });

  const pending = (start?.pending ?? []).flatMap((item) => {
    const known =
      world.pending.find((entry) => entry.record === item.record) ??
      situations.map((situation) => recordLabel(situation, item.record)).find(Boolean);

    return known ? [{ ...item, label: known.label, unit: known.unit }] : [];
  });

  return { pending, title: world.title, values };
}

/** The decisions kept after the lesson's own, newest first; none when it has none yet. */
export function decisionsAfter(world: SituationWorld, lessonId: string): SituationWorldDecision[] {
  const own = world.decisions.findIndex((item) => item.lessonId === lessonId);
  return own === -1 ? [] : world.decisions.slice(0, own);
}

/**
 * Keeping a lesson's run again replays every later kept decision, in order, on what it now leaves:
 * each starts from the world the one before it left. A decision that no longer applies there, or
 * whose screen is gone, is dropped so the world never lists a choice that had no effect.
 */
export function keptWorld({
  choices,
  run,
  start,
  step,
  steps,
  world,
}: {
  choices: readonly SituationChoice[];
  run: Ended;
  start: CarriedWorld | undefined;
  step: SituationStep;
  steps: ReadonlyMap<string, SituationStep>;
  world: SituationWorld;
}): SituationWorld {
  const own = world.decisions.findIndex((item) => item.lessonId === step.lessonId);
  const later = decisionsAfter(world, step.lessonId).toReversed();
  const older = world.decisions.slice(own + 1);

  const situations = [
    step.situation,
    ...later.flatMap((item) => steps.get(item.stepId)?.situation ?? []),
  ];

  const base = own === -1 ? world : labeledStart(start, world, situations);

  let carried = afterRun(base, step.situation, run);
  const kept = [decisionFor(step, choices, start)];
  const dropped: SituationWorldDroppedLesson[] = [];

  for (const decision of later) {
    const next = steps.get(decision.stepId);
    const laterStart = worldCarry(carried);

    const replay = next
      ? runSituation(next.situation, decision.choices, carriedContext(next.situation, laterStart))
      : null;

    if (next && replay?.status === "ended") {
      carried = afterRun(carried, next.situation, replay);
      kept.unshift({ ...decision, start: storedStart(laterStart) });
    } else {
      dropped.push({
        lessonId: decision.lessonId,
        lessonTitle: decision.lessonTitle,
        stepId: decision.stepId,
      });
    }
  }

  const droppedNow = new Set(dropped.map((item) => item.lessonId));

  return {
    ...world,
    ...carried,
    decisions: [...kept, ...older].slice(0, MAX_WORLD_DECISIONS),
    dropped: [
      ...dropped,
      ...world.dropped.filter(
        (item) => item.lessonId !== step.lessonId && !droppedNow.has(item.lessonId),
      ),
    ].slice(0, MAX_WORLD_DECISIONS),
  };
}
