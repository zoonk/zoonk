"use client";

import { useExtracted } from "next-intl";

export function useChallengeWinsLabel(): string {
  const t = useExtracted();

  return t({
    description:
      "The trophy for beating the Trickster: how many challenges the learner has won, under its medal and count.",
    message: "Challenge wins",
  });
}
