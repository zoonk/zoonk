"use client";

import { useExtracted } from "next-intl";
import { useComesBackLine, useLimitSentence } from "./comes-back-words";
import { type LessonLimit, needsAccount, useLessonLimitWords } from "./help-limit-notice";

/** What holds a lesson as one line, beside a button that already says the way on. */
export function HeldLessonLine({ limit }: { limit: LessonLimit }) {
  const t = useExtracted();
  const sentence = useLimitSentence();
  const { opened, provisional, title } = useLessonLimitWords(limit);
  const { line } = useComesBackLine(limit, false);

  if (needsAccount(limit)) {
    return t("Keep going with a free account. Everything you learned comes with you.");
  }

  return (
    <span className={provisional ? "invisible" : undefined}>
      {sentence(opened ? { title } : { line, title })}
    </span>
  );
}
