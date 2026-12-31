import "server-only";
import { findSharedGrade, gradeForEveryone } from "../../../learner/_utils/shared-grades";

export type LineMeaning = {
  /** What the screen asks for: the line's translation, or a prompt in the learner's own language. */
  asked: string;
  otherLines: readonly string[];
  translates: boolean;
};

/**
 * Whether what was heard says what the line means: the grade a typed answer gets, so a wording
 * accepted in writing is accepted aloud. Throws when nobody could tell.
 */
export async function saysTheMeaning({
  heard,
  meaning: { asked, otherLines, translates },
  step: { id: stepId, learnerLanguage, targetLanguage, targetText },
  userId,
}: {
  heard: string;
  meaning: LineMeaning;
  step: { id: string; learnerLanguage: string; targetLanguage: string; targetText: string };
  userId: string;
}): Promise<boolean> {
  const question = { stepId };

  const grading = {
    acceptedAnswers: [targetText, ...otherLines],
    answer: heard,
    keyPoints: [`Does what “${translates ? asked : targetText}” does`],
    language: learnerLanguage,
    practicedLanguage: targetLanguage,
    question: translates
      ? `Say in PRACTICED_LANGUAGE, in any words people would use for it: “${asked}”`
      : asked,
    sampleAnswer: targetText,
  };

  const { isCorrect } =
    (await findSharedGrade({ grading, question })) ??
    (await gradeForEveryone({
      analytics: { contentScope: "personal", distinctId: userId },
      grading,
      question,
    }));

  return isCorrect;
}
