"use client";

import { type ChallengeWinKind } from "@zoonk/core/milestones/collection-contract";
import { type BuddyGlasses } from "@zoonk/utils/buddy";
import { useExtracted } from "next-intl";
import { type LearnBuddy, useBuddyName } from "../buddies/use-buddy-name";

/** The pairs whose rule counts toward a number, drawn with a meter until they're earned. */
export const COUNTED_GLASSES = new Set<BuddyGlasses>(["catEye", "retro"]);

/** What the learner does to earn a pair, as the button that starts it: the feature's own verb. */
export function useGlassesActionLabel(buddy: LearnBuddy | null): (glasses: BuddyGlasses) => string {
  const t = useExtracted();
  const tCollection = useExtracted("collection");
  const buddyName = useBuddyName(buddy);

  return (glasses) => {
    switch (glasses) {
      case "star":
        return t("Start the challenge");
      case "aviator":
        return t("Beat the Trickster");
      case "catEye":
        return t("Do today's missions");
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

/** A counted pair's progress, under its meter. */
export function GlassesCountLine({
  current,
  glasses,
  target,
}: {
  current: number;
  glasses: BuddyGlasses;
  target: number;
}) {
  const t = useExtracted();

  return glasses === "catEye"
    ? t({
        description: "{target} is 7, so a noun that counts it stays plural in every form.",
        message:
          "{current, plural, =0 {# of {target} days with every mission done} one {# of {target} days with every mission done} other {# of {target} days with every mission done}}",
        values: { current, target: String(target) },
      })
    : t("{current} of {target} reviews", { current: String(current), target: String(target) });
}

/** A win's row when the fight kept no title: which kind of fight it was. */
export function useChallengeWinKindName(): (kind: ChallengeWinKind) => string {
  const t = useExtracted();

  return (kind) => {
    switch (kind) {
      case "weeklyTrickster":
        return t("The Trickster");
      case "boss":
        return t("Challenge");
      case "finalBoss":
        return t({
          description: "The plan's last and biggest challenge, a fight with the Trickster.",
          message: "Last challenge",
        });
      default:
        return t("Challenge");
    }
  };
}

export function useChallengeWinsLabel(): string {
  const t = useExtracted();

  return t({
    description:
      "The trophy for beating the Trickster: how many challenges the learner has won, under its medal and count.",
    message: "Challenge wins",
  });
}
