"use client";

import { LANGUAGE_FOCUSES, type LanguageFocus } from "@zoonk/utils/language-focus";
import { ChoiceChevron } from "../_components/choice-chevron";
import { ChoicePicker } from "../_components/choice-picker";
import { SettingChoiceList } from "../onboarding/choice-list";
import { useLanguageFocusWords } from "./language-focus-words";

export function LanguageFocusChoices({
  callsRequirePlus,
  numberKeys = true,
  onPick,
  pending,
  value,
}: {
  callsRequirePlus: boolean;
  numberKeys?: boolean;
  onPick: (focus: LanguageFocus) => void;
  pending: boolean;
  value: LanguageFocus | null;
}) {
  const words = useLanguageFocusWords();

  return (
    <SettingChoiceList
      choices={LANGUAGE_FOCUSES.map((focus) => ({
        description:
          focus === "conversation" ? words.conversationLine({ callsRequirePlus }) : undefined,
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

export function LanguageFocusPicker({
  callsRequirePlus,
  label,
  onPick,
  value,
}: {
  callsRequirePlus: boolean;
  label: string;
  /** False when it couldn't be saved, which keeps the choices open. */
  onPick: (focus: LanguageFocus) => Promise<boolean>;
  value: LanguageFocus;
}) {
  const words = useLanguageFocusWords();

  return (
    <ChoicePicker
      renderChoices={({ pending, pick }) => (
        <LanguageFocusChoices
          callsRequirePlus={callsRequirePlus}
          onPick={pick}
          pending={pending}
          value={value}
        />
      )}
      current={value}
      trigger={<ChoiceChevron label={label} />}
      onPick={onPick}
      title={words.title}
    />
  );
}
