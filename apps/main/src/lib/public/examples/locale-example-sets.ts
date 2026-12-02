import { type SupportedLocale } from "@zoonk/utils/locale";
import { type ExampleSet } from "./example-set";
import { de } from "./sets/de";
import { en } from "./sets/en";
import { es } from "./sets/es";
import { fr } from "./sets/fr";
import { it } from "./sets/it";
import { ja } from "./sets/ja";
import { ko } from "./sets/ko";
import { pl } from "./sets/pl";
import { pt } from "./sets/pt";
import { tr } from "./sets/tr";

const EXAMPLE_SETS: Record<SupportedLocale, ExampleSet> = {
  de,
  en,
  es,
  fr,
  it,
  ja,
  ko,
  pl,
  pt,
  tr,
};

/** Takes the locale, so the Open Graph image, which can't read root params, uses it too. */
export function getLocaleExampleSet(locale: SupportedLocale): ExampleSet {
  return EXAMPLE_SETS[locale];
}
