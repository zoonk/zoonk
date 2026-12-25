import { type SupportedLocale, getSupportedLocaleFromLanguage } from "@zoonk/utils/locale";
import { de } from "./de";
import { en } from "./en";
import { es } from "./es";
import { fr } from "./fr";
import { type GuideWords } from "./guide-words-type";
import { it } from "./it";
import { ja } from "./ja";
import { ko } from "./ko";
import { pl } from "./pl";
import { pt } from "./pt";
import { tr } from "./tr";

const WORDS: Record<SupportedLocale, GuideWords> = { de, en, es, fr, it, ja, ko, pl, pt, tr };

export function guideWords(language: string): GuideWords {
  return WORDS[getSupportedLocaleFromLanguage(language)];
}
