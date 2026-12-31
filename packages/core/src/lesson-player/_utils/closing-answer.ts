import { type Attempt } from "@zoonk/db";
import { awaitsReturn } from "../lesson-run";
import { toScreenTry } from "./screen-try";

/** Misses on the first answer, a self-correction and the end-of-lesson retry; a right answer after them still counts. */
const MAX_MISSES_PER_SCREEN = 3;

/**
 * The answer that settled a screen, from its answers, oldest first: a right one, or its last miss.
 * Tiles put right in place still leave the screen its return at the end. Leave out `isCorrect`
 * before grading: only a right answer closes the screen then.
 */
export function findSettlingAnswer(
  answers: readonly Pick<Attempt, "answer" | "id" | "isCorrect">[],
  isCorrect?: boolean,
): string | null {
  const right = answers.find((answer) => answer.isCorrect);

  if (right) {
    return awaitsReturn(answers.map((answer) => toScreenTry(answer))) ? null : right.id;
  }

  const missedEnough = isCorrect === false && answers.length >= MAX_MISSES_PER_SCREEN;
  return missedEnough ? (answers.at(-1)?.id ?? null) : null;
}
