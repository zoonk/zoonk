"use client";

import { type BuddyGlasses, type BuddyKind } from "@zoonk/utils/buddy";
import { useExtracted } from "next-intl";
import { type LearnBuddy, useBuddyName } from "./use-buddy-name";

export const BUDDY_KINDS: BuddyKind[] = ["zu", "noodle", "beep", "otto"];

export const BUDDY_GLASSES: BuddyGlasses[] = [
  "round",
  "star",
  "aviator",
  "catEye",
  "retro",
  "monocle",
  "diamond",
  "heart",
  "shutter",
  "halfMoon",
  "goggles",
  "hexagon",
  "flipUp",
];

export function BuddyTabName({ buddy }: { buddy: Pick<LearnBuddy, "kind" | "name"> | null }) {
  return useBuddyName(buddy);
}

export function useBuddyGlassesName(): (glasses: BuddyGlasses) => string {
  const t = useExtracted();

  return (glasses) => {
    switch (glasses) {
      case "star":
        return t("Star");
      case "aviator":
        return t("Aviator");
      case "catEye":
        return t("Cat-eye");
      case "retro":
        return t("Retro");
      case "monocle":
        return t("Monocle");
      case "diamond":
        return t("Diamond");
      case "heart":
        return t("Heart");
      case "shutter":
        return t({
          description: "Glasses with horizontal slats across the lenses (shutter shades).",
          message: "Shutter",
        });
      case "halfMoon":
        return t({
          description: "Reading glasses with low half-circle lenses.",
          message: "Half-moon",
        });
      case "goggles":
        return t("Goggles");
      case "hexagon":
        return t("Hexagon");
      case "flipUp":
        return t({
          description: "Glasses with tinted lenses that flip up above the clear ones.",
          message: "Flip-up",
        });
      case "round":
        return t("Round");
      default:
        return t("Round");
    }
  };
}

export function BuddyGlassesName({ glasses }: { glasses: BuddyGlasses }) {
  return useBuddyGlassesName()(glasses);
}

export function BuddyGlassesHowToEarn({
  buddy,
  glasses,
}: {
  buddy: LearnBuddy;
  glasses: BuddyGlasses;
}) {
  const t = useExtracted();
  const buddyName = useBuddyName(buddy);

  switch (glasses) {
    case "star":
      return t({
        description:
          "How the learner earns a pair of glasses. Beating a stage is a game's word: the plan is a path of numbered stages.",
        message: "Beat your first stage",
      });
    case "aviator":
      return t({
        description:
          "How the learner earns a pair of glasses. Beating a stage is a game's word: the plan is a path of numbered stages.",
        message: "Beat 5 stages",
      });
    case "catEye":
      return t("Study on 7 different days");
    case "retro":
      return t("Finish 50 reviews");
    case "monocle":
      return t({
        description:
          "How the learner earns a pair of glasses. Beating a stage is a game's word: the plan is a path of numbered stages.",
        message: "Beat your plan’s last stage",
      });
    case "diamond":
      return t("Ask {buddy} your first question", { buddy: buddyName });
    case "heart":
      return t("Finish your first call");
    case "shutter":
      return t("Finish your first pronunciation practice");
    case "halfMoon":
      return t("Finish your first writing task");
    case "goggles":
      return t("Finish your first mock exam");
    case "hexagon":
      return t("Save your first mind map");
    case "flipUp":
      return t("Get a past mistake right on a later day");
    case "round":
      return t({
        description: "How the learner gets the round glasses: every buddy has them.",
        message: "Comes with your buddy",
      });
    default:
      return t({
        description: "How the learner gets the round glasses: every buddy has them.",
        message: "Comes with your buddy",
      });
  }
}
