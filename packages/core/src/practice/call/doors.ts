import { type PracticeReason } from "@zoonk/ai/tasks/practice/practice-turn";
import { type HeardLine, type PracticeState } from "../mood";

/** The voice says none of these by itself. */
const DECISIONS: ReadonlySet<PracticeReason> = new Set(["agrees", "hangsUp", "outOfTime"]);

/**
 * The voice on a call starts to answer by itself, and knows neither what the other person hides nor what our
 * rules decided. Asked while they may tell, they're given it each time, since somebody may have talked over
 * it before. With an offer on the table our writer always goes on for them: now and then the voice starts
 * with a small yes ("tá", "alright"), and left alone it would stand as an answer our rules never gave.
 */
export function opensDoor({
  heard,
  state: { leaves, reveal, tally, turn },
}: {
  heard: HeardLine;
  state: Pick<PracticeState, "leaves" | "reveal" | "tally" | "turn">;
}): boolean {
  const isSaid = heard !== "silence";
  const isAsked = isSaid && heard.asked && reveal !== "none";
  const isOffered = isSaid && (heard.offered || tally.hasOffer);
  return leaves !== null || DECISIONS.has(turn.reason) || isAsked || isOffered;
}
