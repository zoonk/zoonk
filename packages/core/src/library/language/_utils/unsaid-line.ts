import { type SpokenAnswerMatch, withWords } from "../spoken-answer-match";
import { shareOfLineHeard } from "./heard-letters";

/** Real readings of a line that a transcriber got wrong still kept 79% of its letters or more. */
const MAX_LETTERS_HEARD = 2 / 3;
const MOST_WORDS = 0.5;

/** Whether what one listener wrote is another sentence than the line, not the line said badly. */
export function isAnotherSentence({
  expected,
  heard,
  language,
  match,
}: {
  expected: string;
  heard: string;
  language: string;
  match: SpokenAnswerMatch;
}): boolean {
  return (
    match.score < MOST_WORDS &&
    match.words.some((word) => word.status === "different") &&
    shareOfLineHeard({ expected, heard, language }) <= MAX_LETTERS_HEARD
  );
}

/** From memory, another sentence leaves every word of the line unsaid. */
export function withNothingSaid({ normalizedHeard, words }: SpokenAnswerMatch): SpokenAnswerMatch {
  return withWords(
    words.map(({ text }) => ({ heard: null, status: "missed", text })),
    normalizedHeard,
  );
}
