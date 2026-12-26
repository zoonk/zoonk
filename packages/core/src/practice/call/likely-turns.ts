import { NO_MARKS, type PracticeMarks } from "@zoonk/ai/tasks/practice/practice-marks";
import { type PracticeTurn } from "@zoonk/ai/tasks/practice/practice-turn";
import { type PracticeState, moveMood } from "../mood";
import { opensDoor } from "./doors";

const ASKS = { asked: true };
const ANSWERS_THE_DOUBT = { answered: true, fits: true, promised: true };
const OFFERS_WHAT_FITS = { fits: true, offered: true, promised: true };
const OFFERS_TOO_LATE = { misses: "when", offered: true } as const;
const OFFERS_UNSURE = { misses: "sure", offered: true } as const;

type Likely = readonly Partial<PracticeMarks>[];

/**
 * What people do next, most likely first. Over the lines somebody good had in real chats (25 Dec 2026), these
 * hold what our rules then did in 73% before an offer, 68% once she told what she hides and 84% while she doubts
 * one. A second guess there found 3% more, for twice the money.
 */
function listLikely({ reveal, tally }: PracticeState): Likely {
  if (tally.isHolding) {
    return [ASKS];
  }

  if (tally.hasOffer) {
    return [ANSWERS_THE_DOUBT];
  }

  return reveal === "all" ? [OFFERS_UNSURE, OFFERS_TOO_LATE] : [OFFERS_WHAT_FITS, ASKS];
}

/** Whether our writer would write the same for both: what's wrong with an offer only counts in a no to one. */
export function isSameTurn(one: PracticeTurn, other: PracticeTurn): boolean {
  return (
    one.mood === other.mood &&
    one.reason === other.reason &&
    one.reveal === other.reveal &&
    (one.reason !== "unfit" || (one.misses ?? "none") === (other.misses ?? "none"))
  );
}

/**
 * The turns our writer writes while the line is still being marked. Our rules make them from marks the line may
 * get, and pick one of them or none once it has its own.
 */
export function listLikelyTurns(state: PracticeState): PracticeTurn[] {
  const turns = listLikely(state).flatMap((marks) => {
    const heard = { ...NO_MARKS, ...marks };
    const next = moveMood({ line: heard, state });
    return opensDoor({ heard, state: next }) ? [next.turn] : [];
  });

  return turns.filter(
    (turn, index) => turns.findIndex((other) => isSameTurn(turn, other)) === index,
  );
}
