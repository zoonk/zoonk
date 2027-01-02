import { fitsCard } from "../room/room-set";
import { type GivenQuestion } from "../work/assignment-content";
import { MOST_WITH_CARDS } from "./test-rules";

/** A card has four sides, and a room is asked only so many questions at once. */
export function isForCards(questions: readonly GivenQuestion[]): boolean {
  return questions.length <= MOST_WITH_CARDS && questions.every((question) => fitsCard(question));
}
