"use client";

import { type SignedQuestions } from "@zoonk/core/schools/places/signing-schema";
import { SignWords } from "./sign-words";
import { readQuestionWords } from "./signed-words";

type Question = Parameters<typeof readQuestionWords>[0] & { questionId: string };

/** Signs the question on screen. One its teacher wrote has no button: its words go nowhere. */
export function SignQuestion({
  questionId,
  questions,
  signed,
}: {
  questionId: string | null;
  questions: readonly Question[];
  signed: SignedQuestions | null;
}) {
  if (!signed) {
    return null;
  }

  const question = questions.find(
    (one) => one.questionId === questionId && signed.questionIds.includes(one.questionId),
  );

  return (
    <SignWords signing={signed.signing} words={question ? readQuestionWords(question) : null} />
  );
}
