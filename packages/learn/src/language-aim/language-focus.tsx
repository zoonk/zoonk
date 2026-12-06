"use client";

import { LANGUAGE_FOCUSES, type LanguageFocus } from "@zoonk/core/language/aims/language-focus";
import { Button } from "@zoonk/ui/components/button";
import { ChevronDownIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { ChoicePicker, useChoicePick } from "../_components/choice-picker";
import { SettingChoiceList } from "../onboarding/choice-list";

/** What a language plan gives the most time to, in the words every screen that sets it uses. */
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
    /**
     * What leaning toward conversation brings this learner: calls come with a subscription, so a
     * learner without one hears only what they get and that calls need one.
     */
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

/** `details` says under a choice what it comes to, such as when the plan would end with it. */
export function LanguageFocusChoices({
  callsRequirePlus,
  details,
  numberKeys = true,
  onPick,
  pending,
  value,
}: {
  callsRequirePlus: boolean;
  details?: Partial<Record<LanguageFocus, string>>;
  numberKeys?: boolean;
  onPick: (focus: LanguageFocus) => void;
  pending: boolean;
  value: LanguageFocus | null;
}) {
  const words = useLanguageFocusWords();

  const descriptions: Record<LanguageFocus, string | undefined> = {
    balanced: details?.balanced,
    conversation: [words.conversationLine({ callsRequirePlus }), details?.conversation]
      .filter(Boolean)
      .join(" · "),
  };

  return (
    <SettingChoiceList
      choices={LANGUAGE_FOCUSES.map((focus) => ({
        description: descriptions[focus],
        label: words.name(focus),
        value: focus,
      }))}
      label={words.title}
      numberKeys={numberKeys}
      onPick={onPick}
      pending={pending}
      value={value}
    />
  );
}

function PickedFocusChoices({
  callsRequirePlus,
  value,
}: {
  callsRequirePlus: boolean;
  value: LanguageFocus;
}) {
  const { pending, pick } = useChoicePick();

  return (
    <LanguageFocusChoices
      callsRequirePlus={callsRequirePlus}
      onPick={pick}
      pending={pending}
      value={value}
    />
  );
}

/** A row's own edit: its chevron opens the two choices, and a pick saves at once. */
export function LanguageFocusPicker({
  callsRequirePlus,
  label,
  onPick,
  value,
}: {
  callsRequirePlus: boolean;
  /** The row's name, for the button's label. */
  label: string;
  /** False when it couldn't be saved, which keeps the choices open. */
  onPick: (focus: LanguageFocus) => Promise<boolean>;
  value: LanguageFocus;
}) {
  const t = useExtracted();
  const words = useLanguageFocusWords();

  return (
    <ChoicePicker
      choices={<PickedFocusChoices callsRequirePlus={callsRequirePlus} value={value} />}
      current={value}
      onPick={onPick}
      title={words.title}
      trigger={
        <Button
          aria-label={t("Edit {field}", { field: label })}
          className="text-muted-foreground -my-2 shrink-0"
          edge="end"
          size="icon"
          variant="ghost"
        />
      }
    >
      <ChevronDownIcon aria-hidden="true" />
    </ChoicePicker>
  );
}
