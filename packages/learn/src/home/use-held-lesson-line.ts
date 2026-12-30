"use client";

import { useComesBackLine, useLimitSentence } from "../_components/comes-back-words";
import { type LessonLimit, useLessonLimitWords } from "../_components/help-limit-notice";

/** What holds a lesson as one line, beside a button that already says Subscribe. */
export function useHeldLessonLine(limit: LessonLimit): { hidden: boolean; text: string } {
  const sentence = useLimitSentence();
  const { opened, provisional, title } = useLessonLimitWords(limit);
  const { line } = useComesBackLine(limit, false);

  return { hidden: provisional === true, text: sentence(opened ? { title } : { line, title }) };
}
