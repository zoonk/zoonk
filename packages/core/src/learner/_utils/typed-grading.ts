import "server-only";
import { gradeTypedAnswer } from "@zoonk/ai/tasks/grading/grade-typed-answer";
import { type ClaimSubject } from "../../entitlements/_utils/find-sponsor";
import { claimModelGrade } from "./model-grading";
import { type TypedItem, getTypedQuestionText, isAcceptedWithoutModel } from "./typed-items";

export type TypedVerdict = { feedback: string | null; isCorrect: boolean };

/** May call a model, without claiming small AI help; after its daily per-question cap only accepted answers count. */
export async function gradeTypedItemAnswer({
  item,
  claimId,
  practicedLanguage,
  subject,
  text,
  userId,
}: {
  item: TypedItem;
  claimId?: string;
  practicedLanguage: string | null;
  subject: ClaimSubject;
  text: string;
  userId: string;
}): Promise<TypedVerdict> {
  if (!text.trim()) {
    return { feedback: null, isCorrect: false };
  }

  const claim = await claimModelGrade({
    id: claimId,
    question: { itemId: item.id },
    subject,
    userId,
  });

  if (!claim) {
    return { feedback: null, isCorrect: isAcceptedWithoutModel({ item, practicedLanguage, text }) };
  }

  const { content } = item;

  const { data } = await gradeTypedAnswer({
    acceptedAnswers: content.acceptedAnswers,
    analytics: {
      contentScope: "personal",
      distinctId: userId,
      ...(claim.holdId && { holdId: claim.holdId }),
    },
    answer: text,
    keyPoints: content.keyPoints,
    language: item.language,
    practicedLanguage,
    question: getTypedQuestionText(item),
    sampleAnswer: content.sampleAnswer,
  });

  return { feedback: data.feedback, isCorrect: data.isCorrect };
}
