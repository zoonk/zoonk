"use client";

import { type MockQuestion } from "@zoonk/core/exams/mocks/mock-view-contract";
import { useExtracted } from "next-intl";
import { useWrittenPlace } from "./mock-labels";

/** An answer sheet cell's spoken name: the question's, and whether the learner marked it "Not sure". */
export function useQuestionCellLabel({
  question,
  unsure,
}: {
  question: MockQuestion;
  unsure: boolean;
}): string {
  const t = useExtracted();

  const writtenPlace = useWrittenPlace();

  const label =
    question.format === "essay"
      ? writtenPlace(question).label
      : t("Question {number}", { number: String(question.number) });

  return unsure
    ? t({
        description:
          'A cell of the mock exam\'s answer sheet the learner marked with the "Not sure" button. {question} is "Question 12" or "Written part", so use a form that agrees with both.',
        message: "{question}, not sure",
        values: { question: label },
      })
    : label;
}
