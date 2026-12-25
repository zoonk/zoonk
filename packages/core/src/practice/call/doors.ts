import { type PracticeReason } from "@zoonk/ai/tasks/practice/practice-turn";
import { type HeardLine, type PracticeState } from "../mood";

/** The voice says none of these by itself. */
const DECISIONS: ReadonlySet<PracticeReason> = new Set(["agrees", "hangsUp", "outOfTime"]);

/**
 * The voice on a call starts to answer by itself, and knows neither what the other person hides nor what our
 * rules decided. Asked something, or with an offer on the table, it thinks out loud, and our writer always goes
 * on for it: left alone nobody would hear an answer, or a small yes it starts with now and then ("tá",
 * "alright") would stand as one our rules never gave. What they hide they're given each time they're asked,
 * since somebody may have talked over it before.
 */
export function opensDoor({
  heard,
  state: { leaves, tally, turn },
}: {
  heard: HeardLine;
  state: Pick<PracticeState, "leaves" | "tally" | "turn">;
}): boolean {
  const isSaid = heard !== "silence";
  const isAsked = isSaid && (heard.asked || heard.askedLimit);
  const isOffered = isSaid && (heard.offered || tally.hasOffer);
  return leaves !== null || DECISIONS.has(turn.reason) || isAsked || isOffered;
}
