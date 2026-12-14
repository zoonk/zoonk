"use client";

import {
  type CheckpointView,
  type DuelDecision,
} from "@zoonk/core/checkpoints/checkpoint-contract";
import { isTricksterDuel } from "@zoonk/core/sessions/brain-power";
import { useExtracted } from "next-intl";

export function useChallengeName(
  checkpoint: Pick<CheckpointView, "kind" | "weeklyActivity">,
): string {
  const t = useExtracted();
  return isTricksterDuel(checkpoint) ? t("Beat the Trickster") : t("Challenge");
}

export function useDuelDecisionLabel() {
  const t = useExtracted();

  return (decision: DuelDecision) =>
    decision === "won"
      ? t("You won")
      : t({
          description:
            "Said when the learner lost a quiz duel to a character called the Trickster. Don't give the Trickster a gender where your language can avoid it.",
          message: "The Trickster won",
        });
}
