import { type WrittenScreen } from "@zoonk/ai/tasks/lesson-writer/written-lesson-schema";
import { findBareLatex } from "@zoonk/utils/bare-latex";
import {
  type TextLayout,
  findPlaceholderText,
  findUnrenderedMarkdown,
} from "@zoonk/utils/text-flaws";
import {
  findAnswerKeyProblems,
  findEquivalentOptions,
  findOptionDataProblems,
} from "../../_utils/option-checks";

type ScreenFlaw = {
  code: "answerKey" | "duplicateOptions" | "markdown" | "optionData" | "placeholder" | "rawMath";
  problem: string;
};

export function findAnswerFlaws({
  language,
  screen,
}: {
  language: string;
  screen: WrittenScreen;
}): ScreenFlaw[] {
  if (screen.kind === "typedAnswer") {
    if (!screen.acceptedAnswers.some((answer) => answer.trim())) {
      return [
        {
          code: "answerKey",
          problem:
            "Use a choice question for reasoning. A typed exam answer needs a specific term or value and its accepted forms.",
        },
      ];
    }

    return findAnswerKeyProblems(screen).map((problem) => ({ code: "answerKey", problem }));
  }

  if (screen.kind !== "check" && screen.kind !== "hookGuess") {
    return [];
  }

  const options = screen.options.map((option) => option.text);
  const data = screen.kind === "check" ? [screen.context, screen.question] : [screen.question];

  return [
    ...findEquivalentOptions({ language, texts: options }).map((problem) => ({
      code: "duplicateOptions" as const,
      problem,
    })),
    ...findOptionDataProblems({ data, options }).map((problem) => ({
      code: "optionData" as const,
      problem,
    })),
  ];
}

export function findTextFlaws({
  layout,
  text,
}: {
  layout: TextLayout | null;
  text: string;
}): ScreenFlaw[] {
  return [
    ...(layout ? findUnrenderedMarkdown({ layout, text }) : []).map((problem) => ({
      code: "markdown" as const,
      problem,
    })),
    ...(layout ? findBareLatex({ layout, text }) : []).map((problem) => ({
      code: "rawMath" as const,
      problem,
    })),
    ...findPlaceholderText(text).map((problem) => ({ code: "placeholder" as const, problem })),
  ];
}
