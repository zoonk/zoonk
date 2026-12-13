"use client";

import { useExtracted } from "next-intl";

export function useUnitCallName() {
  const t = useExtracted();

  return (call: {
    characterName?: string | null;
    scenarioTitle?: string | null;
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
