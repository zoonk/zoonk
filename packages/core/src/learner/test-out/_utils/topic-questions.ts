import { type ItemFormat } from "@zoonk/db";
import {
  LOW_GUESS_ANSWERS_TO_SKIP,
  isLowGuessTap,
  isQuickChoice,
} from "../../_utils/placement-guess-rate";

/** How many of a topic's questions are still to be written. */
export function countMissingQuestions(
  rows: readonly { content: unknown; format: ItemFormat }[],
): number {
  const quick = rows.some((row) => isQuickChoice(row)) ? 0 : 1;

  return (
    quick + Math.max(0, LOW_GUESS_ANSWERS_TO_SKIP - rows.filter((row) => isLowGuessTap(row)).length)
  );
}

/** A topic's questions: one quick choice, then the low-guess taps that confirm it. Empty without all of them. */
export function pickTopicQuestions<Row extends { content: unknown; format: ItemFormat }>(
  rows: readonly Row[],
): Row[] {
  const quick = rows.find((row) => isQuickChoice(row));
  const lowGuess = rows.filter((row) => isLowGuessTap(row)).slice(0, LOW_GUESS_ANSWERS_TO_SKIP);

  return quick && lowGuess.length === LOW_GUESS_ANSWERS_TO_SKIP ? [quick, ...lowGuess] : [];
}
