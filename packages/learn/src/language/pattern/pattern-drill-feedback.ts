import { type MistakePatternView } from "@zoonk/core/language/patterns/pattern-contract";

export type DrillQuestion = MistakePatternView["drill"][number];

export type DrillFeedback = {
  correctAnswer: { selectedIndex: number };
  explanation: string | null;
  isCorrect: boolean;
};

function isSameAnswer(chosen: string, answer: string): boolean {
  return chosen.trim() === answer.trim();
}

export function toDrillFeedback({
  answer,
  question,
}: {
  answer: string | null;
  question: DrillQuestion;
}): DrillFeedback | null {
  if (answer === null) {
    return null;
  }

  return {
    correctAnswer: {
      selectedIndex: question.options.findIndex((option) => isSameAnswer(option, question.answer)),
    },
    explanation: question.feedback,
    isCorrect: isSameAnswer(answer, question.answer),
  };
}
