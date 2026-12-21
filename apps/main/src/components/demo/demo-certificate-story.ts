import { getLocaleExampleSet } from "@/lib/public/examples/locale-example-sets";
import { type SupportedLocale } from "@zoonk/utils/locale";
/** The language the page's example learner moves abroad to speak: English in London, or Spanish in Mexico City. */
export function getExampleTargetLanguage(locale: SupportedLocale): "en" | "es" {
  return getLocaleExampleSet(locale).move === "london" ? "en" : "es";
}
