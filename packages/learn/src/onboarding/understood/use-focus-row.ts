"use client";

import { type LanguageFocus } from "@zoonk/utils/language-focus";
import { useLanguageFocusWords } from "../../language-aim/language-focus-words";
import { type UnderstoodRow } from "./use-understood-rows";

export function useFocusRow() {
  const words = useLanguageFocusWords();

  return (
    focus: { callsRequirePlus: boolean; value: LanguageFocus } | null,
  ): UnderstoodRow | null =>
    focus && {
      editable: { key: "languageFocus", kind: "focus" },
      focus,
      id: "languageFocus",
      label: words.title,
      note:
        focus.value === "conversation"
          ? words.conversationLine({ callsRequirePlus: focus.callsRequirePlus })
          : undefined,
      value: words.name(focus.value),
    };
}
