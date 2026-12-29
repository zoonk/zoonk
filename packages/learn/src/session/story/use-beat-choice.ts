"use client";

import { LEFT, untilNavigation } from "@zoonk/utils/page-visit";
import { useExtracted } from "next-intl";
import { useStillMounted } from "../../_utils/use-still-mounted";
import { toBuddyGlasses } from "../../ceremonies/use-ceremony-copy";
import { type ShownReminderAsk } from "../../reminders/reminder-offer";
import { useSessionAction } from "../use-session-action";
import { type StoryBeat } from "./story-beats";
import { type StoryHost, useStoryHost } from "./story-host";

/** Taking what a screen offers; `leaves` when that opens another page instead of the next screen. */
type Offer = { label: string; leaves: boolean; take: () => Promise<boolean> };

function getGlassesOffer({
  beat,
  host,
  label,
}: {
  beat: StoryBeat;
  host: StoryHost | null;
  label: string;
}): Offer | null {
  const glasses =
    beat.kind === "milestone" && beat.milestoneKind === "glasses" ? toBuddyGlasses(beat.key) : null;

  const wear = host?.wearGlasses;
  return glasses && wear ? { label, leaves: false, take: () => wear(glasses) } : null;
}

function getNextLevelOffer({
  beat,
  host,
  label,
}: {
  beat: StoryBeat;
  host: StoryHost | null;
  label: string;
}): Offer | null {
  const offer = beat.kind === "nextLevel" && beat.offer.kind !== "related" ? beat.offer : null;
  const accept = host?.acceptNextLevel;

  return offer && accept ? { label, leaves: true, take: () => accept(offer) } : null;
}

function useOffer({ ask, beat }: { ask: ShownReminderAsk | null; beat: StoryBeat }): Offer | null {
  const t = useExtracted();
  const host = useStoryHost();

  if (beat.kind === "week") {
    return (
      ask && {
        label: ask.signsUp ? t("Create a free account") : t("Remind me"),
        leaves: ask.signsUp,
        take: ask.turnOn,
      }
    );
  }

  return (
    getGlassesOffer({
      beat,
      host,
      label: t({
        description:
          "Puts the new glasses on the learner's buddy. The buddy wears them, not the learner.",
        message: "Wear them",
      }),
    }) ??
    getNextLevelOffer({
      beat,
      host,
      label: t({
        description: "Button that starts the next level of a plan the learner just finished.",
        message: "Keep going",
      }),
    })
  );
}

/**
 * A screen that offers something (glasses to wear, a daily reminder, the next level): "Not now"
 * beside the button that takes it, until the learner answers. Null on every other screen.
 */
export function useBeatChoice({
  answer,
  ask,
  beat,
  onAnswer,
  onNext,
}: {
  answer: boolean | undefined;
  ask: ShownReminderAsk | null;
  beat: StoryBeat;
  onAnswer?: (answer: boolean) => void;
  onNext: () => void;
}) {
  const offer = useOffer({ ask, beat });
  const stillMounted = useStillMounted();

  const save = useSessionAction({
    action: async () => {
      const taken = offer && (await untilNavigation(offer.take()).catch(() => false));

      if (taken === LEFT) {
        return true;
      }

      if (taken && !offer?.leaves && stillMounted()) {
        onAnswer?.(true);
        onNext();
      }

      return Boolean(taken);
    },
  });

  if (!offer || answer !== undefined) {
    return null;
  }

  return {
    ...save,
    decline: () => {
      ask?.decline();
      onAnswer?.(false);
      onNext();
    },
    label: offer.label,
  };
}
