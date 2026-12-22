"use client";

import { type BeltColor, getBeltStartBrainPower } from "@zoonk/utils/belt-level";
import { type BuddyGlasses, type BuddyStage } from "@zoonk/utils/buddy";
import { useExtracted, useFormatter } from "next-intl";
import { toBeltColor, useBeltName } from "../_utils/use-belt-name";
import { BUDDY_GLASSES } from "../buddies/buddy-labels";
import { type LearnBuddy, useBuddyName } from "../buddies/use-buddy-name";

export type CeremonyMilestone = {
  beltStartBrainPower?: number;
  id: string;
  /** The belt color, the buddy stage, the glasses, or `trapHunter:<boss>` for a badge. */
  key: string;
  kind: "badge" | "belt" | "glasses" | "buddyStage";
};

type CeremonyCopy = { action: string; detail: string; title: string };

const BUDDY_STAGES: BuddyStage[] = ["baby", "young", "adult"];

export function toBuddyGlasses(key: string): BuddyGlasses | null {
  return BUDDY_GLASSES.find((glasses) => glasses === key) ?? null;
}

function useGlassesCopy(glasses: BuddyGlasses | null): Omit<CeremonyCopy, "action"> {
  const t = useExtracted();

  switch (glasses) {
    case "star":
      return {
        detail: t({
          description:
            "What earned the learner's new glasses. Beating a stage is a game's word: the plan is a path of numbered stages.",
          message: "For beating your first stage.",
        }),
        title: t("Star glasses!"),
      };
    case "aviator":
      return {
        detail: t({
          description:
            "What earned the learner's new glasses. Beating a stage is a game's word: the plan is a path of numbered stages.",
          message: "For beating 5 stages.",
        }),
        title: t("Aviator glasses!"),
      };
    case "catEye":
      return { detail: t("For studying on 7 different days."), title: t("Cat-eye glasses!") };
    case "retro":
      return { detail: t("For finishing 50 reviews."), title: t("Retro glasses!") };
    case "monocle":
      return {
        detail: t({
          description:
            "What earned the learner's new glasses. Beating a stage is a game's word: the plan is a path of numbered stages.",
          message: "For beating your plan’s last stage.",
        }),
        title: t("A monocle!"),
      };
    case "diamond":
      return { detail: t("For asking your first question."), title: t("Diamond glasses!") };
    case "heart":
      return { detail: t("For finishing your first call."), title: t("Heart glasses!") };
    case "shutter":
      return {
        detail: t("For finishing your first pronunciation practice."),
        title: t("Shutter glasses!"),
      };
    case "halfMoon":
      return {
        detail: t("For finishing your first writing task."),
        title: t("Half-moon glasses!"),
      };
    case "goggles":
      return { detail: t("For finishing your first mock exam."), title: t("Goggles!") };
    case "hexagon":
      return { detail: t("For saving your first mind map."), title: t("Hexagon glasses!") };
    case "flipUp":
      return {
        detail: t("For getting a past mistake right on a later day."),
        title: t("Flip-up glasses!"),
      };
    case "round":
    case null:
      return { detail: t("They come with your buddy."), title: t("New glasses!") };
    default:
      return { detail: t("They come with your buddy."), title: t("New glasses!") };
  }
}

function useStageLine({ buddyName, key }: { buddyName: string; key: string }): string {
  const t = useExtracted();
  const stage = BUDDY_STAGES.find((candidate) => candidate === key) ?? "young";

  switch (stage) {
    case "adult":
      return t("{buddy} is fully grown, thanks to your Brain Power.", { buddy: buddyName });
    case "baby":
    case "young":
      return t("Your Brain Power helped {buddy} grow.", { buddy: buddyName });
    default:
      return t("Your Brain Power helped {buddy} grow.", { buddy: buddyName });
  }
}

function useBeltCopy(color: BeltColor | null, threshold?: number): Omit<CeremonyCopy, "action"> {
  const t = useExtracted();
  const format = useFormatter();
  const beltName = useBeltName();

  if (!color) {
    return { detail: t("Your Brain Power earned it."), title: t("A new belt!") };
  }

  return {
    detail: t("{points} Brain Power", {
      points: format.number(threshold ?? getBeltStartBrainPower(color)),
    }),
    title: t("{belt}!", { belt: beltName(color) }),
  };
}

/** Fixed translated lines: nothing random, and never a comparison with anyone else. */
export function useCeremonyCopy({
  buddy,
  canWear,
  milestone,
}: {
  buddy: LearnBuddy | null;
  canWear: boolean;
  milestone: CeremonyMilestone;
}): CeremonyCopy {
  const t = useExtracted();
  const buddyName = useBuddyName(buddy);
  const glasses = useGlassesCopy(toBuddyGlasses(milestone.key));
  const stageLine = useStageLine({ buddyName, key: milestone.key });
  const belt = useBeltCopy(toBeltColor(milestone.key), milestone.beltStartBrainPower);
  const continueLabel = t("Continue");

  switch (milestone.kind) {
    case "belt":
      return { ...belt, action: continueLabel };
    case "buddyStage":
      return {
        action: continueLabel,
        detail: stageLine,
        title: t({
          description: "A celebration title: the buddy grew into its next stage, Young or Adult.",
          message: "{buddy} grew up!",
          values: { buddy: buddyName },
        }),
      };
    case "glasses":
      return {
        ...glasses,
        action: canWear
          ? t({
              description:
                "Puts the new glasses on the learner's buddy. The buddy wears them, not the learner.",
              message: "Wear them",
            })
          : continueLabel,
      };
    case "badge":
      return { action: continueLabel, detail: "", title: "" };
    default:
      return { action: continueLabel, detail: "", title: "" };
  }
}
