import { type StudyBlock } from "./session-types";

/**
 * A mistakes row still to open whose questions were all fixed elsewhere since it was laid out.
 * A finished row keeps what it recorded.
 */
export function isAlreadyFixed(
  block: Pick<StudyBlock, "questions" | "screen" | "status">,
): boolean {
  return (
    block.screen === "mistakesPractice" &&
    block.questions === 0 &&
    block.status !== "completed" &&
    block.status !== "skipped"
  );
}
