"use client";

import { type ExamChoiceView } from "@zoonk/core/exams/choices/exam-choice-contract";
import { useExtracted } from "next-intl";

/** True when candidates may take every option, so a pick has no limit worth saying. */
export function takesAny({ options, take }: Pick<ExamChoiceView, "options" | "take">): boolean {
  return take > 1 && take >= options.length;
}

export function useChoiceLeftOutLine(choice: Pick<ExamChoiceView, "options" | "take">): string {
  const t = useExtracted();
  const { take } = choice;

  if (takesAny(choice)) {
    return t({
      description:
        "Under a question asking which options of an exam the learner will take, when they may take any number of them, such as the elective papers of a national exam. Until they pick, their plan has none of the options.",
      message: "Your plan includes the ones you pick.",
    });
  }

  if (take > 1) {
    return t({
      description:
        "Under a question asking which options of an exam the learner will take, such as two of its subject modules. Until they pick, their plan has none of the options. {take} is how many they can pick, always 2 or more.",
      message: "Pick up to {take, number} so your plan includes them.",
      values: { take },
    });
  }

  return t({
    description:
      "Under a question asking which option of an exam the learner will take, such as its foreign language. Until they pick, their plan has none of the options.",
    message: "Pick one so your plan includes it.",
  });
}
