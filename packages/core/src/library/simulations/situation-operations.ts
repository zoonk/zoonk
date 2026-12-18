import {
  type SituationChoice,
  type SituationEngine,
  type SituationMove,
  type SituationOperation,
} from "../steps/contract/simulation-content";
import { isOnSteps } from "./situation-shape-parts";
import { type RunState, type SituationRunContext, SituationRunError } from "./situation-state";
import { evaluate, holds, scopeOf, toUnit } from "./situation-values";

const MAX_OPERATIONS_PER_RUN = 2000;

export type Apply = {
  context: SituationRunContext;
  extra?: Readonly<Record<string, number>>;
  situation: SituationEngine;
  state: RunState;
};

/** Where a move sends the run: a later beat, or its end with an outcome. */
type Jump = { beat: string } | { outcome: string };

export type BeatPlayed = { end: string } | { next: number };

function quantityOf(situation: SituationEngine, id: string) {
  const quantity = situation.quantities.find((item) => item.id === id);

  if (!quantity) {
    throw new SituationRunError(`Unknown quantity "${id}"`);
  }

  return quantity;
}

function write({ situation, state }: Apply, id: string, next: number) {
  const quantity = quantityOf(situation, id);
  const from = state.values[id] ?? 0;

  if (next < quantity.min || next > quantity.max) {
    state.flags.push({
      kind: "bounds",
      message: `${quantity.id} reaches ${next}, outside ${quantity.min}…${quantity.max}`,
    });
  }

  if (next !== from) {
    state.changes.push({ from, quantity: id, to: next, turn: state.turn });
  }

  state.values[id] = next;
}

function amountFor(
  apply: Apply,
  quantityId: string,
  source: string,
  scope: Record<string, number>,
) {
  const quantity = quantityOf(apply.situation, quantityId);
  return toUnit(evaluate(source, scope), quantity.unit, apply.state, quantity.id);
}

function schedule(
  operation: Extract<SituationOperation, { op: "schedule" }>,
  apply: Apply,
  scope: Record<string, number>,
) {
  const { situation, state } = apply;
  const record = situation.records.find((item) => item.id === operation.record);

  if (!record) {
    throw new SituationRunError(`Unknown record "${operation.record}"`);
  }

  const amount = amountFor(apply, record.target, operation.amount, scope);
  const count = toUnit(evaluate(operation.count, scope), { kind: "count" }, state, record.id);

  if (count < 1 || count > record.maxCount) {
    state.flags.push({ kind: "pending", message: `${record.id} runs ${count} turns` });
  }

  state.pending.push({ amount, count, record: record.id, remaining: count });

  if (state.pending.filter((item) => item.record === record.id).length > record.maxPending) {
    state.flags.push({ kind: "pending", message: `More than ${record.maxPending} ${record.id}` });
  }
}

function countOperation(state: RunState) {
  state.operations += 1;

  if (state.operations > MAX_OPERATIONS_PER_RUN) {
    throw new SituationRunError("The run doesn't end");
  }
}

export function applyOperation(operation: SituationOperation, apply: Apply): Jump | null {
  const { context, extra, situation, state } = apply;
  countOperation(state);
  const scope = scopeOf(situation, state, context, extra);

  if (operation.when && !holds(operation.when, scope, state)) {
    return null;
  }

  switch (operation.op) {
    case "set":
      write(
        apply,
        operation.quantity,
        amountFor(apply, operation.quantity, operation.value, scope),
      );

      return null;
    case "add": {
      const amount = amountFor(apply, operation.quantity, operation.amount, scope);
      write(apply, operation.quantity, (state.values[operation.quantity] ?? 0) + amount);
      return null;
    }
    case "transfer": {
      const amount = amountFor(apply, operation.from, operation.amount, scope);
      write(apply, operation.from, (state.values[operation.from] ?? 0) - amount);
      write(apply, operation.to, (state.values[operation.to] ?? 0) + amount);
      return null;
    }
    case "schedule":
      schedule(operation, apply, scope);
      return null;
    case "reveal":
      state.revealed.add(operation.fact);
      return null;
    case "goto":
      return { beat: operation.beat };
    case "end":
      return { outcome: operation.outcome };
    default:
      return operation satisfies never;
  }
}

export function applyPending(apply: Apply) {
  const { situation, state } = apply;

  for (const item of state.pending) {
    const record = situation.records.find((entry) => entry.id === item.record);

    if (record) {
      write(apply, record.target, (state.values[record.target] ?? 0) + item.amount);
      item.remaining -= 1;
    }
  }

  state.pending = state.pending.filter((item) => item.remaining > 0);
}

type EngineMove = Pick<SituationMove, "id" | "inputs" | "ops">;

function inputValues(move: EngineMove, choice: SituationChoice): Record<string, number> {
  const unknown = Object.keys(choice.inputs).find(
    (key) => !move.inputs.some((input) => input.id === key),
  );

  if (unknown) {
    throw new SituationRunError(`Move "${move.id}" has no input "${unknown}"`);
  }

  return Object.fromEntries(
    move.inputs.map((input) => {
      const value = choice.inputs[input.id] ?? input.start;

      if (value < input.min || value > input.max || !isOnSteps(value, input)) {
        throw new SituationRunError(`Input "${input.id}" can't be ${value}`);
      }

      return [input.id, value];
    }),
  );
}

function applyRule(move: EngineMove, apply: Apply) {
  const { rule } = apply.context;

  if (!rule) {
    return;
  }

  const slot = apply.situation.ruleSlots.find((item) => item.id === rule.slot);
  const trigger = slot?.triggers.find((item) => item.id === rule.trigger);
  const action = slot?.actions.find((item) => item.id === rule.action);

  if (!trigger || !action) {
    throw new SituationRunError("The rule names no slot, trigger or action");
  }

  const { input } = action;

  if (rule.value < input.min || rule.value > input.max || !isOnSteps(rule.value, input)) {
    throw new SituationRunError(`The rule's amount can't be ${rule.value}`);
  }

  if (trigger.move === move.id) {
    for (const operation of action.ops) {
      applyOperation(operation, { ...apply, extra: { [input.id]: rule.value } });
    }
  }
}

export function playBeat(beatIndex: number, choice: SituationChoice, apply: Apply): BeatPlayed {
  const beat = apply.situation.beats[beatIndex];

  if (!beat || choice.beat !== beat.id) {
    throw new SituationRunError(`Expected a choice for beat "${beat?.id}", got "${choice.beat}"`);
  }

  const move = beat.moves.find((item) => item.id === choice.move);

  if (!move) {
    throw new SituationRunError(`Beat "${beat.id}" has no move "${choice.move}"`);
  }

  const extra = inputValues(move, choice);
  const jumps = move.ops.map((operation) => applyOperation(operation, { ...apply, extra }));
  const jump = jumps.findLast((item) => item !== null);

  applyRule(move, apply);

  if (!jump) {
    return { next: beatIndex + 1 };
  }

  if ("outcome" in jump) {
    return { end: jump.outcome };
  }

  return { next: apply.situation.beats.findIndex((item) => item.id === jump.beat) };
}
