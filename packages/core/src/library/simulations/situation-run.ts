import {
  type Situation,
  type SituationChoice,
  type SituationEngine,
} from "../steps/contract/simulation-content";
import { type Apply, applyOperation, applyPending, playBeat } from "./situation-operations";
import {
  type PendingRecord,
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
  type SituationRule,
  type SituationRunContext,
  type SituationRunResult,
  type SituationSnapshot,
} from "./situation-state";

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

function firstOutcome<TOutcome extends SituationEngine["outcomes"][number]>(
  outcomes: readonly TOutcome[],
  scope: Record<string, number>,
  state: RunState,
): TOutcome | undefined {
  return outcomes.find((outcome) => !outcome.when || holds(outcome.when, scope, state));
}

export function seededPending(situation: Pick<SituationEngine, "records">): PendingRecord[] {
  return situation.records.flatMap((record) =>
    record.start ? [{ ...record.start, record: record.id }] : [],
  );
}

function initialState(situation: SituationEngine, context: SituationRunContext): RunState {
  return {
    changes: [],
    flags: [],
    operations: 0,
    pending: (context.pending ?? seededPending(situation)).map((item) => ({ ...item })),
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

type Cursor = { beatIndex: number; played: number };

/** Plays this turn's beats: the beat still awaiting a choice, the outcome a move ended on, or null. */
function playTurn<TSituation extends SituationEngine>({
  apply,
  choices,
  cursor,
  situation,
}: {
  apply: Apply;
  choices: readonly SituationChoice[];
  cursor: Cursor;
  situation: TSituation;
}): { awaiting: TSituation["beats"][number] } | { end: TSituation["outcomes"][number] } | null {
  while (situation.beats[cursor.beatIndex]?.turn === apply.state.turn) {
    const beat: TSituation["beats"][number] | undefined = situation.beats[cursor.beatIndex];
    const choice = choices[cursor.played];

    if (!beat) {
      return null;
    }

    if (!choice) {
      return { awaiting: beat };
    }

    const result = playBeat(cursor.beatIndex, choice, apply);
    cursor.played += 1;

    if ("end" in result) {
      const outcome = situation.outcomes.find((item) => item.id === result.end);

      if (!outcome) {
        throw new SituationRunError(`Unknown outcome "${result.end}"`);
      }

      return { end: outcome };
    }

    cursor.beatIndex = result.next;
  }

  return null;
}

function closeTurn(apply: Apply) {
  const { situation, state } = apply;

  applyPending(apply);
  situation.eachTurn.end.forEach((operation) => applyOperation(operation, apply));

  state.trace.push({
    pending: state.pending.map((item) => ({ ...item })),
    turn: state.turn,
    values: { ...state.values },
  });
}

function run<TSituation extends SituationEngine>(
  situation: TSituation,
  choices: readonly SituationChoice[],
  context: SituationRunContext,
): SituationRunResult<TSituation> {
  type Ending = { outcome: TSituation["outcomes"][number]; turn: number };

  const state = initialState(situation, context);
  const apply: Apply = { context, situation, state };
  const eachTurnOutcomes = situation.outcomes.filter((outcome) => outcome.check === "eachTurn");
  const cursor: Cursor = { beatIndex: 0, played: 0 };
  let ended: Ending | null = null;
  let endedBy: Ending | null = null;

  for (let turn = 0; turn < situation.turns.length && !endedBy; turn += 1) {
    state.turn = turn;
    situation.eachTurn.start.forEach((operation) => applyOperation(operation, apply));

    const played = playTurn({ apply, choices, cursor, situation });

    if (played && "awaiting" in played) {
      return { beat: played.awaiting, state: snapshot(state), status: "awaiting" };
    }

    closeTurn(apply);

    if (!ended) {
      const outcome = firstOutcome(eachTurnOutcomes, scopeOf(situation, state, context), state);
      ended = outcome ? { outcome, turn } : null;
    }

    endedBy = played ? { outcome: played.end, turn } : null;
  }

  if (cursor.played < choices.length) {
    throw new SituationRunError(`${choices.length - cursor.played} choice(s) left over`);
  }

  const settled = ended ?? endedBy;

  const outcome =
    settled?.outcome ??
    firstOutcome(
      situation.outcomes.filter((item) => item.check === "end"),
      scopeOf(situation, state, context),
      state,
    );

  if (!outcome) {
    throw new SituationRunError("The run ends in no outcome");
  }

  return { outcome, outcomeTurn: settled?.turn ?? null, state: snapshot(state), status: "ended" };
}

/** The same choices give the same trace on every platform: the golden corpus proves each port. */
export function runSituation<TSituation extends SituationEngine>(
  situation: TSituation,
  choices: readonly SituationChoice[],
  context: SituationRunContext = {},
): SituationRunResult<TSituation> {
  try {
    return run(situation, choices, context);
  } catch (error) {
    if (error instanceof SituationRunError) {
      return { error: error.message, status: "invalid" };
    }

    throw error;
  }
}

function defaultChoice(beat: SituationEngine["beats"][number]): SituationChoice {
  const move = beat.moves[0];
  return { beat: beat.id, inputs: {}, move: move?.id ?? "" };
}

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
