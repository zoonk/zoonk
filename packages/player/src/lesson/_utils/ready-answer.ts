import { type LessonPlayerAnswer } from "../lesson-player-types";

const WORD_OR_NUMBER = /[\p{L}\p{N}]/u;

/** A sign or a stray mark alone, such as "-" from the sign key, isn't an answer yet. */
export function hasText(text: string): boolean {
  return WORD_OR_NUMBER.test(text);
}

export function isAnswerReady(answer: LessonPlayerAnswer | undefined): boolean {
  if (!answer) {
    return false;
  }

  if (answer.kind === "typedAnswer" || answer.kind === "spokenAnswer") {
    return hasText(answer.text);
  }

  return true;
}
