"use client";

import { useExtracted } from "next-intl";

/**
 * A unit's call, named on the Plan, on Today and on its button by who the learner calls, with the
 * situation beside it once both are written; until then, by what it is.
 */
export function useUnitCallName() {
  const t = useExtracted();

  return (call: {
    characterName?: string;
    scenarioTitle?: string;
  }): { situation: string | null; title: string } => ({
    situation: call.characterName ? (call.scenarioTitle ?? null) : null,
    title: call.characterName
      ? t({
          description:
            'A short live voice call after a unit, named by the character the learner talks to, like "Call Ana". Also the button that starts it.',
          message: "Call {name}",
          values: { name: call.characterName },
        })
      : t({
          description:
            "A short live voice call after a unit whose character and situation aren't written yet.",
          message: "Practice call",
        }),
  });
}
