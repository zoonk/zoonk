"use client";

import {
  type ChallengeWinKind,
  type CollectionGlasses,
} from "@zoonk/core/milestones/collection-contract";
import { useExtracted } from "next-intl";
import { type LearnBuddy, useBuddyName } from "../buddies/use-buddy-name";

/** What the learner does to earn a pair, as the button that starts it: the feature's own verb. */
export function useGlassesActionLabel(
  buddy: LearnBuddy | null,
): (pair: Pick<CollectionGlasses, "glasses" | "opens">) => string {
  const t = useExtracted();
  const tCollection = useExtracted("collection");
  const buddyName = useBuddyName(buddy);

  return ({ glasses, opens }) => {
    // A language's stages have no fight: its lessons earn the pairs a fight earns elsewhere.
    if (opens?.kind === "today" && glasses !== "catEye") {
      return t({
        description:
          "A button on the learner's collection that opens Today, where their next lesson is.",
        message: "Continue your lessons",
      });
    }

    switch (glasses) {
      case "star":
        return t("Start the challenge");
      case "aviator":
        return t({
          description: "[label] Collection button that opens the weekly Trickster duel.",
          message: "Beat the Trickster",
        });
      case "catEye":
        return t("Do today’s missions");
      case "retro":
        return tCollection({
          description:
            "[action] Opens today's review, where the learner reviews what they studied.",
          message: "Review",
        });
      case "monocle":
        return t("Start the last challenge");
      case "diamond":
        return t("Ask {buddy} a question", { buddy: buddyName });
      case "heart":
        return t("Start a call");
      case "shutter":
        return t("Practice pronunciation");
      case "halfMoon":
        return t({ description: "A mission to practice an essay.", message: "Practice writing" });
      case "goggles":
        return t("Take a mock exam");
      case "hexagon":
        return t("Open mind maps");
      case "flipUp":
        return t("Practice mistakes");
      case "round":
        return t("Continue");
      default:
        return t("Continue");
    }
  };
}

/** A win's row when the fight kept no title: which kind of fight it was, else a challenge. */
export function useChallengeWinKindName(): (kind: ChallengeWinKind | null) => string {
  const t = useExtracted();

  return (kind) => {
    switch (kind ?? "boss") {
      case "weeklyTrickster":
        return t("The Trickster");
      case "finalBoss":
        return t({
          description: "The plan's last and biggest challenge, a fight with the Trickster.",
          message: "Last challenge",
        });
      case "boss":
        return t("Challenge");
      default:
        return t("Challenge");
    }
  };
}
