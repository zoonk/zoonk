import "server-only";
import { type ClaimSubject } from "../../entitlements/_utils/find-sponsor";
import { claimModelGrade } from "./model-grading";
import { type TypedGrading, findSharedGrade, gradeForEveryone } from "./shared-grades";
import { type TypedItem, getTypedQuestionText, isAcceptedWithoutModel } from "./typed-items";

export type TypedVerdict = { feedback: string | null; isCorrect: boolean };

/**
 * Reuses the grade of whoever typed the same answer before. Otherwise it may call a model, without
 * claiming small AI help; after its daily per-question cap only accepted answers count.
 */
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

  const { content } = item;
  const question = { itemId: item.id };

  const grading: TypedGrading = {
    acceptedAnswers: content.acceptedAnswers,
    answer: text,
    keyPoints: content.keyPoints,
    language: item.language,
    practicedLanguage,
    question: getTypedQuestionText(item),
    sampleAnswer: content.sampleAnswer,
  };

  const shared = await findSharedGrade({ grading, question });

  if (shared) {
    return { feedback: shared.feedback, isCorrect: shared.isCorrect };
  }

  const claim = await claimModelGrade({ id: claimId, question, subject, userId });

  if (!claim) {
    return { feedback: null, isCorrect: isAcceptedWithoutModel({ item, practicedLanguage, text }) };
  }

  const { feedback, isCorrect } = await gradeForEveryone({
    analytics: {
      contentScope: "personal",
      distinctId: userId,
      ...(claim.holdId && { holdId: claim.holdId }),
    },
    grading,
    question,
  });

  return { feedback, isCorrect };
}
