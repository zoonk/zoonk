import {
  type Situation,
  type SituationBeat,
  type SituationChoice,
  type SituationOutcome,
} from "../steps/contract/simulation-content";
import { type Apply, applyOperation, applyPending, playBeat } from "./situation-operations";
import {
  type RunState,
  type SituationRunContext,
  SituationRunError,
  type SituationRunResult,
  type SituationSnapshot,
} from "./situation-state";
import { holds, scopeOf } from "./situation-values";

export {
  type PendingRecord,
  SITUATION_MARGIN,
  type SituationChange,
  type SituationRule,
  type SituationRunContext,
  type SituationRunResult,
  type SituationSnapshot,
  type TurnTrace,
} from "./situation-state";
export { roundHalfEven } from "./situation-values";

function snapshot(state: RunState): SituationSnapshot {
  return {
    changes: state.changes,
    flags: state.flags,
    pending: state.pending.map((item) => ({ ...item })),
    revealed: [...state.revealed],
    trace: state.trace,
    values: { ...state.values },
  };
}

function firstOutcome(
  outcomes: readonly SituationOutcome[],
  scope: Record<string, number>,
  state: RunState,
): SituationOutcome | undefined {
  return outcomes.find((outcome) => !outcome.when || holds(outcome.when, scope, state));
}

function initialState(situation: Situation, context: SituationRunContext): RunState {
  return {
    changes: [],
    flags: [],
    operations: 0,
    pending: [],
    revealed: new Set(),
    trace: [],
    turn: 0,
    values: Object.fromEntries(
      situation.quantities.map((quantity) => [
        quantity.id,
        context.starts?.[quantity.id] ?? quantity.start,
      ]),
    ),
  };
}

function run(
  situation: Situation,
  choices: readonly SituationChoice[],
  context: SituationRunContext,
): SituationRunResult {
  const state = initialState(situation, context);
  const apply: Apply = { context, situation, state };
  const eachTurnOutcomes = situation.outcomes.filter((outcome) => outcome.check === "eachTurn");
  let beatIndex = 0;
  let played = 0;
  let ended: { outcome: SituationOutcome; turn: number } | null = null;

  for (let turn = 0; turn < situation.turns.length; turn += 1) {
    state.turn = turn;
    situation.eachTurn.start.forEach((operation) => applyOperation(operation, apply));

    while (situation.beats[beatIndex]?.turn === turn) {
      const beat = situation.beats[beatIndex];
      const choice = choices[played];

      if (!beat) {
        break;
      }

      if (!choice) {
        return { beat, state: snapshot(state), status: "awaiting" };
      }

      beatIndex = playBeat(beatIndex, choice, apply);
      played += 1;
    }

    applyPending(apply);
    situation.eachTurn.end.forEach((operation) => applyOperation(operation, apply));

    state.trace.push({
      pending: state.pending.map((item) => ({ ...item })),
      turn,
      values: { ...state.values },
    });

    if (!ended) {
      const outcome = firstOutcome(eachTurnOutcomes, scopeOf(situation, state, context), state);
      ended = outcome ? { outcome, turn } : null;
    }
  }

  if (played < choices.length) {
    throw new SituationRunError(`${choices.length - played} choice(s) left over`);
  }

  const outcome =
    ended?.outcome ??
    firstOutcome(
      situation.outcomes.filter((item) => item.check === "end"),
      scopeOf(situation, state, context),
      state,
    );

  if (!outcome) {
    throw new SituationRunError("The run ends in no outcome");
  }

  return { outcome, outcomeTurn: ended?.turn ?? null, state: snapshot(state), status: "ended" };
}

/**
 * Plays a situation from its start (or carried values) with the learner's choices, one per beat
 * reached, in order. The same choices always give the same trace on every platform: the golden
 * corpus proves each port against this one.
 */
export function runSituation(
  situation: Situation,
  choices: readonly SituationChoice[],
  context: SituationRunContext = {},
): SituationRunResult {
  try {
    return run(situation, choices, context);
  } catch (error) {
    if (error instanceof SituationRunError) {
      return { error: error.message, status: "invalid" };
    }

    throw error;
  }
}

/** The default choice at a beat: its first move with every input at its start. */
export function defaultChoice(beat: SituationBeat): SituationChoice {
  const move = beat.moves[0];
  return { beat: beat.id, inputs: {}, move: move?.id ?? "" };
}

/**
 * Fills in a whole run: each beat reached takes the preferred choice for it, else the fallback's,
 * else its first move. The way back uses it when a changed move leads to beats the learner skipped.
 */
export function completeChoices(
  situation: Situation,
  preferred: readonly SituationChoice[],
  fallback: readonly SituationChoice[],
  context: SituationRunContext = {},
): SituationChoice[] {
  const choices: SituationChoice[] = [];

  for (let index = 0; index <= situation.beats.length; index += 1) {
    const result = runSituation(situation, choices, context);

    if (result.status !== "awaiting") {
      return choices;
    }

    const { beat } = result;

    choices.push(
      preferred.find((choice) => choice.beat === beat.id) ??
        fallback.find((choice) => choice.beat === beat.id) ??
        defaultChoice(beat),
    );
  }

  return choices;
}
