"use client";

import { useLimitSentence } from "../_components/comes-back-words";
import { type LessonLimit, useLessonLimitWords } from "../_components/help-limit-notice";

/** What holds a lesson as one line, over the buttons that are its way on. */
export function useHeldLessonLine(limit: LessonLimit): { hidden: boolean; text: string } {
  const sentence = useLimitSentence();
  const words = useLessonLimitWords(limit);

  return { hidden: words.provisional === true, text: sentence(words) };
}
