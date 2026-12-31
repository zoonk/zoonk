"use client";

import { useExtracted } from "next-intl";
import { useLimitSentence } from "./comes-back-words";
import { type LessonLimit, needsAccount, useLessonLimitWords } from "./help-limit-notice";

/** What holds a lesson as one line, beside a button that already says the way on. */
export function HeldLessonLine({ limit }: { limit: LessonLimit }) {
  const t = useExtracted();
  const sentence = useLimitSentence();
  const words = useLessonLimitWords(limit);

  if (needsAccount(limit)) {
    return t("Keep going with a free account. Everything you learned comes with you.");
  }

  return <span className={words.provisional ? "invisible" : undefined}>{sentence(words)}</span>;
}
