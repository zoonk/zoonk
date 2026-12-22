import { type SupportedLocale } from "@zoonk/utils/locale";

/**
 * The words a company page's box starts with, as the catalog translates "I want to" in
 * `packages/learn`. The page's example finishes the same sentence, so its writer reads them here;
 * the test keeps both the same.
 */
export const COMPANY_BOX_LABELS: Record<SupportedLocale, string> = {
  de: "Ich möchte",
  en: "I want to",
  es: "Quiero",
  fr: "Je veux",
  it: "Voglio",
  ja: "やりたいこと",
  ko: "하고 싶은 것",
  pl: "Chcę",
  pt: "Quero",
  tr: "Hedefim",
};
