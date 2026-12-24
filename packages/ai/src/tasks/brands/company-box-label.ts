import { DEFAULT_LOCALE, type SupportedLocale, getContentLocale } from "@zoonk/utils/locale";
import { getRegister } from "../_utils/country-packs";

/**
 * The words a company page's box starts with, as the catalog translates "I want to" in
 * `packages/learn`. The page's example finishes the same sentence, so its writer reads them here;
 * the test keeps both the same.
 */
const COMPANY_BOX_LABELS: Record<SupportedLocale, string> = {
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

/**
 * Fills what a company page's writer has to share with the words our apps put around its own: the
 * box's label, which the example finishes, and whether the page says "tu" or "vous".
 */
export function fillPageWords({ language, prompt }: { language: string; prompt: string }): string {
  const locale = getContentLocale(language) ?? DEFAULT_LOCALE;

  return prompt
    .replaceAll("{{BOX_LABEL}}", () => COMPANY_BOX_LABELS[locale])
    .replaceAll("{{REGISTER}}", () => getRegister({ locale, variety: null }));
}
