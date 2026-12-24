"use client";

import { useExtracted } from "next-intl";

/** Why something given can't be changed. */
export function useGivenRefusals(): Record<string, string> {
  const t = useExtracted();

  return {
    alsoSomebodyElses: t({
      description:
        "Somebody can't change something given, since it's for people they don't lead too.",
      message: "It’s for another team too. Ask whoever runs training.",
    }),
    dayPassed: t({
      description: "Somebody gave a course by a day in the past.",
      message: "That day has passed. Pick another one.",
    }),
    everyoneIsTheirs: t({
      description: "A lead can't change something the whole company was given.",
      message: "Everyone has it. Ask whoever runs training.",
    }),
  };
}
