import {
  type Situation,
  type SituationChoice,
  type SituationEngine,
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

export type Ended<TSituation extends SituationEngine = Situation> = Extract<
  SituationRunResult<TSituation>,
  { status: "ended" }
>;

function grid(input: Pick<SituationInput, "max" | "min" | "step">): number[] {
  const count = Math.round((input.max - input.min) / input.step);

  return Array.from({ length: count + 1 }, (_, index) =>
    Math.min(input.max, input.min + index * input.step),
  );
}

function product(sets: readonly (readonly Record<string, number>[])[]): Record<string, number>[] {
  return sets.reduce<Record<string, number>[]>(
    (combos, set) => combos.flatMap((combo) => set.map((item) => ({ ...combo, ...item }))),
    [{}],
  );
}

function beatOptions(situation: SituationEngine, beatId: string): SituationChoice[] {
  const beat = situation.beats.find((item) => item.id === beatId);

  return (beat?.moves ?? []).flatMap((move) =>
    product(move.inputs.map((input) => grid(input).map((value) => ({ [input.id]: value })))).map(
      (inputs) => ({ beat: beatId, inputs, move: move.id }),
    ),
  );
}

function carriedRecordOptions(situation: Situation): PendingRecord[][] {
  const seeds = seededPending(situation);

  return situation.records.reduce<PendingRecord[][]>(
    (combos, record) => {
      const { carry } = record;

      const options: PendingRecord[][] = carry
        ? [
            [],
            ...grid(carry.amount).flatMap((amount) =>
              Array.from({ length: carry.maxRemaining }, (_, index) => [
                { amount, count: index + 1, record: record.id, remaining: index + 1 },
              ]),
            ),
          ]
        : [seeds.filter((item) => item.record === record.id)];

      return combos.flatMap((combo) => options.map((option) => [...combo, ...option]));
    },
    [[]],
  );
}

export function startContexts(situation: Situation): SituationRunContext[] {
  const carries =
    situation.quantities.some((quantity) => quantity.carry) ||
    situation.records.some((record) => record.carry);

  if (!carries) {
    return [{}];
  }

  const starts = product(
    situation.quantities.map((quantity) =>
      quantity.carry ? grid(quantity.carry).map((value) => ({ [quantity.id]: value })) : [{}],
    ),
  );

  const pendings = carriedRecordOptions(situation);

  return [
    {},
    ...starts.flatMap((start) => pendings.map((pending) => ({ pending, starts: start }))),
  ];
}

export function ruleOptions(situation: Situation): (SituationRule | null)[] {
  return [
    null,
    ...situation.ruleSlots.flatMap((slot) =>
      slot.triggers.flatMap((trigger) =>
        slot.actions.flatMap((action) =>
          grid(action.input).map((value) => ({
            action: action.id,
            slot: slot.id,
            trigger: trigger.id,
            value,
          })),
        ),
      ),
    ),
  ];
}

export type Enumeration<TSituation extends SituationEngine = Situation> = {
  budget: { left: number };
  context: SituationRunContext;
  onAwait?: (
    awaiting: Extract<SituationRunResult<TSituation>, { status: "awaiting" }>,
    choices: SituationChoice[],
  ) => void;
  onEnd: (run: Ended<TSituation>, choices: SituationChoice[]) => void;
};

export function enumerate<TSituation extends SituationEngine>(
  situation: TSituation,
  prefix: SituationChoice[],
  enumeration: Enumeration<TSituation>,
  invalid: string[],
): boolean {
  const result = runSituation(situation, prefix, enumeration.context);

  if (result.status === "invalid") {
    invalid.push(`${describe(prefix)}: ${result.error}`);
    return true;
  }

  if (result.status === "ended") {
    enumeration.budget.left -= 1;

    if (enumeration.budget.left < 0) {
      return false;
    }

    enumeration.onEnd(result, prefix);
    return true;
  }

  enumeration.onAwait?.(result, prefix);

  return beatOptions(situation, result.beat.id).every((choice) =>
    enumerate(situation, [...prefix, choice], enumeration, invalid),
  );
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
