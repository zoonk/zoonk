import {
  type Situation,
  type SituationChoice,
  type SituationInput,
} from "../steps/contract/simulation-content";
import {
  type PendingRecord,
  type SituationRule,
  type SituationRunContext,
  type SituationRunResult,
  runSituation,
  seededPending,
} from "./situation-run";

export type Ended = Extract<SituationRunResult, { status: "ended" }>;

/**
 * Every value is listed lazily: a situation with fine steps has more combinations than fit in
 * memory, and the run budget refuses it before they're all reached.
 */
function* grid(input: Pick<SituationInput, "max" | "min" | "step">): Generator<number> {
  const count = Math.round((input.max - input.min) / input.step);

  for (let index = 0; index <= count; index += 1) {
    yield Math.min(input.max, input.min + index * input.step);
  }
}

function* product<T>(
  sets: readonly (() => Iterable<T>)[],
  combine: (combo: T, item: T) => T,
  combo: T,
): Generator<T> {
  const [first, ...rest] = sets;

  if (!first) {
    yield combo;
    return;
  }

  for (const item of first()) {
    yield* product(rest, combine, combine(combo, item));
  }
}

function inputValues(inputs: readonly Pick<SituationInput, "id" | "max" | "min" | "step">[]) {
  return product<Record<string, number>>(
    inputs.map((input) => () => grid(input).map((value) => ({ [input.id]: value }))),
    (combo, item) => ({ ...combo, ...item }),
    {},
  );
}

function* beatOptions(situation: Situation, beatId: string): Generator<SituationChoice> {
  const beat = situation.beats.find((item) => item.id === beatId);

  for (const move of beat?.moves ?? []) {
    yield* inputValues(move.inputs).map((inputs) => ({ beat: beatId, inputs, move: move.id }));
  }
}

function* carriedOptions(
  record: Situation["records"][number],
  seeds: readonly PendingRecord[],
): Generator<PendingRecord[]> {
  const { carry } = record;

  if (!carry) {
    yield seeds.filter((item) => item.record === record.id);
    return;
  }

  yield [];

  for (const amount of grid(carry.amount)) {
    for (let remaining = 1; remaining <= carry.maxRemaining; remaining += 1) {
      yield [{ amount, count: remaining, record: record.id, remaining }];
    }
  }
}

function carriedRecordOptions(situation: Situation) {
  const seeds = seededPending(situation);

  return product<PendingRecord[]>(
    situation.records.map((record) => () => carriedOptions(record, seeds)),
    (combo, option) => [...combo, ...option],
    [],
  );
}

function* startContexts(situation: Situation): Generator<SituationRunContext> {
  yield {};

  const carried = situation.quantities.flatMap((quantity) =>
    quantity.carry ? [{ ...quantity.carry, id: quantity.id }] : [],
  );

  if (carried.length === 0 && !situation.records.some((record) => record.carry)) {
    return;
  }

  const starts = inputValues(carried);

  for (const start of starts) {
    yield* carriedRecordOptions(situation).map((pending) => ({ pending, starts: start }));
  }
}

export function* ruleOptions(situation: Situation): Generator<SituationRule | null> {
  yield null;

  for (const slot of situation.ruleSlots) {
    for (const trigger of slot.triggers) {
      for (const action of slot.actions) {
        yield* grid(action.input).map((value) => ({
          action: action.id,
          slot: slot.id,
          trigger: trigger.id,
          value,
        }));
      }
    }
  }
}

/** Every context a situation runs on: each carried start with each rule the learner may set. */
export function* runContexts(situation: Situation): Generator<SituationRunContext> {
  for (const start of startContexts(situation)) {
    yield* ruleOptions(situation).map((rule) => ({ ...start, rule }));
  }
}

export type Enumeration = {
  budget: { left: number };
  context: SituationRunContext;
  onAwait?: (
    awaiting: Extract<SituationRunResult, { status: "awaiting" }>,
    choices: SituationChoice[],
  ) => void;
  onEnd: (run: Ended, choices: SituationChoice[]) => void;
};

export function enumerate(
  situation: Situation,
  prefix: SituationChoice[],
  enumeration: Enumeration,
  invalid: string[],
): boolean {
  const result = runSituation(situation, prefix, enumeration.context);

  if (result.status === "awaiting") {
    enumeration.onAwait?.(result, prefix);

    return beatOptions(situation, result.beat.id).every((choice) =>
      enumerate(situation, [...prefix, choice], enumeration, invalid),
    );
  }

  enumeration.budget.left -= 1;

  if (enumeration.budget.left < 0) {
    return false;
  }

  if (result.status === "invalid") {
    invalid.push(`${describe(prefix)}: ${result.error}`);
  } else {
    enumeration.onEnd(result, prefix);
  }

  return true;
}

export function describe(choices: readonly SituationChoice[]): string {
  const moves = choices.map((choice) => {
    const inputs = Object.entries(choice.inputs).map(([key, value]) => `${key}=${value}`);
    return inputs.length > 0 ? `${choice.move}(${inputs.join(", ")})` : choice.move;
  });

  return moves.length > 0 ? moves.join(" → ") : "start";
}

export function describeContext(context: SituationRunContext): string {
  const starts = Object.entries(context.starts ?? {}).map(([key, value]) => `${key}=${value}`);

  const pending = (context.pending ?? []).map(
    (item) => `${item.record} ${item.amount}×${item.remaining}`,
  );

  const rule = context.rule ? [`rule ${context.rule.action}=${context.rule.value}`] : [];
  const parts = [...starts, ...pending, ...rule];
  return parts.length > 0 ? ` [${parts.join(", ")}]` : "";
}
