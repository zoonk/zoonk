import "server-only";
import { type LessonStepAnswer } from "../contract";
import { gradeStepAnswer } from "../grade-step-answer";
import { type PlayableLibraryStep } from "../playable-lesson";
import { toStoredAnswer } from "./stored-answer";

/** What somebody answered, in words, beside what was right. Null for a screen with nothing to say. */
export function readGradedAnswer({
  answer,
  language,
  step,
  targetLanguage,
}: {
  answer: LessonStepAnswer;
  language: string;
  step: PlayableLibraryStep;
  targetLanguage: string | null;
}) {
  const graded = gradeStepAnswer({
    answer: toStoredAnswer({ answer, language: targetLanguage, step }),
    language,
    step,
  });

  return graded?.answerText
    ? {
        correctAnswer: graded.correctAnswer,
        feedback: graded.feedback,
        isCorrect: graded.isCorrect,
        selectedAnswer: graded.answerText,
      }
    : null;
}
