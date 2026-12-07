"use client";

import { type LanguageFocus } from "@zoonk/utils/language-focus";
import { useExtracted } from "next-intl";

export function useLanguageFocusWords() {
  const t = useExtracted();

  const names: Record<LanguageFocus, string> = {
    balanced: t({
      description:
        "A choice of what a language plan practices most: every skill (reading, listening, writing, speaking) evenly.",
      message: "Balanced",
    }),
    conversation: t({
      description:
        "A choice of what a language plan practices most: speaking with people, with short calls and practice said out loud.",
      message: "Conversation",
    }),
  };

  return {
    conversationLine: ({ callsRequirePlus }: { callsRequirePlus: boolean }): string =>
      callsRequirePlus
        ? t({
            description:
              'Under "Conversation", for a learner without a subscription: what the choice gives them, and that the calls need a subscription.',
            message:
              "More speaking: practice you say out loud. A short call after each unit needs a subscription.",
          })
        : t({
            description:
              'Under "Conversation": a short live call with a character after each unit, and practice sentences the learner says aloud.',
            message: "More speaking: a short call after each unit and practice you say out loud",
          }),
    name: (focus: LanguageFocus): string => names[focus],
    title: t({
      description:
        "Titles the choice of what a language plan practices most: conversation, or every skill evenly.",
      message: "What to practice most",
    }),
  };
}
