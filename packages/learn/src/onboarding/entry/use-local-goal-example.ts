"use client";

import { getLanguageNameInSentence } from "@zoonk/utils/languages";
import { useAppLocale } from "../../_utils/locale";

/**
 * Messages name it in a `select`, so each language writes it with its own article ("o ENEM", "le
 * bac").
 */
type LocalExam =
  | "abitur"
  | "bac"
  | "enem"
  | "exani"
  | "kyotsu"
  | "matura"
  | "maturita"
  | "sat"
  | "suneung"
  | "yks";

const LOCAL_EXAMS: Record<string, LocalExam> = {
  de: "abitur",
  en: "sat",
  es: "exani",
  fr: "bac",
  it: "maturita",
  ja: "kyotsu",
  ko: "suneung",
  pl: "matura",
  pt: "enem",
  tr: "yks",
};

/** The language suggested is never the page's own. */
export function useLocalGoalExample(): { exam: LocalExam; language: string } {
  const locale = useAppLocale();
  const spoken = locale === "en" ? "es" : "en";

  return {
    exam: LOCAL_EXAMS[locale] ?? "sat",
    language: getLanguageNameInSentence({ targetLanguage: spoken, userLanguage: locale }),
  };
}
