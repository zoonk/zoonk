"use client";

import { Button } from "@zoonk/ui/components/button";
import { LANGUAGE_FOCUSES, type LanguageFocus } from "@zoonk/utils/language-focus";
import { ChevronDownIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { ChoicePicker } from "../_components/choice-picker";
import { SettingChoiceList } from "../onboarding/choice-list";
import { useLanguageFocusWords } from "./language-focus-words";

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
  const t = useExtracted();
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
