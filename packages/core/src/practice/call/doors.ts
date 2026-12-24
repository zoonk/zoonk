import { type PracticeReason } from "@zoonk/ai/tasks/practice/practice-turn";
import { type HeardLine, type PracticeState } from "../mood";

/** The voice says none of these by itself. */
const DECISIONS: ReadonlySet<PracticeReason> = new Set([
  "agrees",
  "hangsUp",
  "holdsBack",
  "outOfTime",
  "unfit",
]);

/**
 * The voice on a call starts to answer by itself, and knows neither what the other person hides nor what our
 * rules decided. Asked while they may tell, they're given it each time, since somebody may have talked over
 * it before.
 */
export function opensDoor({
  heard,
  state: { leaves, reveal, turn },
}: {
  heard: HeardLine;
  state: Pick<PracticeState, "leaves" | "reveal" | "turn">;
}): boolean {
  const isAsked = heard !== "silence" && heard.asked && reveal !== "none";
  return leaves !== null || DECISIONS.has(turn.reason) || isAsked;
}
