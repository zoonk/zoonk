"use client";

import { type LanguageAimView } from "@zoonk/core/language/aims/language-aims";
import { useExtracted } from "next-intl";
import { useAimWords } from "../../language-aim/use-aim-words";
import { type UnderstoodRow } from "./use-understood-rows";

/** A language goal's aim changes by its choices, never as free text, which would stop sizing it. */
export function useTargetRow() {
  const t = useExtracted();
  const words = useAimWords();

  return function toTargetRow({
    languageAim,
    target,
  }: {
    languageAim: LanguageAimView | null;
    target: string | null;
  }): UnderstoodRow | null {
    if (languageAim?.aim) {
      return {
        aimChoices: languageAim.choices,
        editable: { key: "targetScore", kind: "aim" },
        id: "targetScore",
        label: words.title(languageAim.targetLanguage),
        note: words.label(languageAim.aim) ?? undefined,
        value: languageAim.label ?? languageAim.aim,
      };
    }

    return target && !languageAim
      ? {
          editable: { key: "targetScore", kind: "text" },
          id: "targetScore",
          label: t("Target score"),
          value: target,
        }
      : null;
  };
}
