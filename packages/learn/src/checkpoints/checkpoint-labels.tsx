"use client";

import { type CheckpointView } from "@zoonk/core/checkpoints/checkpoint-contract";
import { isTricksterDuel } from "@zoonk/core/sessions/brain-power";
import { useExtracted } from "next-intl";

/** A duel's one name, the same on its header and its result. A set of questions with no duel is a challenge. */
export function useChallengeName(
  checkpoint: Pick<CheckpointView, "kind" | "weeklyActivity">,
): string {
  const t = useExtracted();
  return isTricksterDuel(checkpoint) ? t("The Trickster") : t("Challenge");
}
