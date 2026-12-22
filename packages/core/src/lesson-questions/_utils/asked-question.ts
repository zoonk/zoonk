import { type CreateLessonQuestionInput, type LessonScreenSuggestion } from "../contract";

export type WordSuggestion = (input: {
  language: string;
  suggestion: LessonScreenSuggestion;
}) => Promise<string>;

export type AskedQuestion = { question: string; suggestion: LessonScreenSuggestion | null };

/** Ignore client text for recognized suggestions so private learner words can never enter a shared answer. */
export async function toAskedQuestion({
  input,
  language,
  wordSuggestion,
}: {
  input: CreateLessonQuestionInput;
  language: string;
  wordSuggestion?: WordSuggestion;
}): Promise<AskedQuestion> {
  if (!input.suggestion || !wordSuggestion) {
    return { question: input.question, suggestion: null };
  }

  return {
    question: await wordSuggestion({ language, suggestion: input.suggestion }),
    suggestion: input.suggestion,
  };
}
