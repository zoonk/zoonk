"use client";

import { useExtracted, useFormatter } from "next-intl";

export function useWrongAnswerCost() {
  const t = useExtracted();
  const format = useFormatter();

  return (wrongPenalty: number) =>
    wrongPenalty === 1
      ? t("A wrong answer cancels a right one")
      : t({
          description: '{share} is a percentage, like "25%".',
          message: "A wrong answer costs {share} of a right one",
          values: {
            share: format.number(wrongPenalty, { maximumFractionDigits: 2, style: "percent" }),
          },
        });
}
