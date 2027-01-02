import { type SpokenDispute, dismissDispute, isDisputed } from "@zoonk/learn/speech/spoken-dispute";
import { omitKeys } from "@zoonk/utils/records";
import { type LessonPlayerState, getCurrentStep } from "../lesson-player-state";

function dropLastMiss(
  misses: LessonPlayerState["misses"],
  stepId: string,
): LessonPlayerState["misses"] {
  const index = misses.findLastIndex((miss) => miss.stepId === stepId);
  return index === -1 ? misses : misses.toSpliced(index, 1);
}

/** What wasn't a miss has no reason to come back, unless the learner is already there. */
function dropReturn({ position, queue }: LessonPlayerState, stepId: string): string[] {
  const kept = queue.filter(
    (id, index) => id !== stepId || index <= position || queue.indexOf(id) === index,
  );

  return kept.length === queue.length ? queue : kept;
}

/**
 * The server's answer to "I said it right" on the take a screen shows. A disputed take counts
 * neither way, as a take that wasn't checked: its first verdict, its miss, the streak it broke and
 * its return at the end go. An answer that lands after the learner left that verdict arrives
 * dismissed (`dropLeftTake`), even once they came back to it; "I said it right" tapped again on the
 * revisited verdict starts fresh.
 */
export function changeDispute(
  state: LessonPlayerState,
  change: { dispute: SpokenDispute | null; stepId: string; takeId: string },
): LessonPlayerState {
  const { stepId, takeId } = change;
  const result = state.results[stepId];

  if (result?.dispute?.takeId !== takeId) {
    return state;
  }

  const restarted = change.dispute?.status === "sending" && result.dispute.status !== "sending";
  const shown = getCurrentStep(state)?.id === stepId && (!result.dispute.left || restarted);
  const dispute = shown ? change.dispute : dismissDispute(change.dispute);

  if (!isDisputed(dispute) || result.disputed) {
    return { ...state, results: { ...state.results, [stepId]: { ...result, dispute } } };
  }

  return {
    ...state,
    firstVerdicts: omitKeys(state.firstVerdicts, [stepId]),
    misses: dropLastMiss(state.misses, stepId),
    queue: dropReturn(state, stepId),
    results: { ...state.results, [stepId]: { ...result, dispute, disputed: true } },
  };
}

/**
 * Once its verdict is dismissed, a take's recording can no longer be sent, so it isn't kept, and
 * what the bar's note said about "I said it right" isn't said again.
 */
export function dropLeftTake(state: LessonPlayerState, next: LessonPlayerState): LessonPlayerState {
  const left = getCurrentStep(state);
  const result = left ? next.results[left.id] : undefined;
  const stays = getCurrentStep(next)?.id === left?.id && next.phase === state.phase;

  if (!left || !result?.dispute || stays) {
    return next;
  }

  return {
    ...next,
    results: { ...next.results, [left.id]: { ...result, dispute: dismissDispute(result.dispute) } },
  };
}
