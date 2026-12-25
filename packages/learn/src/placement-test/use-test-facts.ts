"use client";

import { useExtracted } from "next-intl";
import { useFormatDuration } from "../_utils/time-format";

export function useTestFacts() {
  const t = useExtracted();
  const formatDuration = useFormatDuration();

  const question = ({ number, total }: { number: number; total: number }): string =>
    t("Question {number, number} of up to {total, number}", { number, total });

  return {
    about: (minutes: number): string =>
      t({
        description:
          "[duration] An approximate amount of time an activity takes, such as about two minutes.",
        message: "About {time}",
        values: { time: formatDuration(minutes) },
      }),
    nextQuestion: ({ answered, total }: { answered: number; total: number }): string | null =>
      answered < total ? question({ number: answered + 1, total }) : null,
    question,
    upToQuestions: (count: number): string =>
      t({
        description: "The most questions a test asks. It can end sooner.",
        message: "Up to {count, plural, one {# question} other {# questions}}",
        values: { count },
      }),
  };
}
