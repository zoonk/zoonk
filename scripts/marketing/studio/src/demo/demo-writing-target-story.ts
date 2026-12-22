import "server-only";
import { getExampleTargetLanguage } from "@/components/demo/demo-certificate-story";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { getExtracted } from "next-intl/server";
import { type DemoCriterionCard } from "./demo-writing-story";

/** The learner's sentence in the language they're learning, and the words a softer request swaps in. */
const REQUESTS = {
  en: {
    end: "please",
    from: "I want",
    quote: "I want a table for two for tomorrow at eight.",
    to: "I'd like",
  },
  es: {
    end: "por favor",
    from: "Quiero",
    quote: "Quiero una mesa para dos personas para mañana a las ocho.",
    to: "Quisiera",
  },
} as const;

/** A language learner's short text, written in the language they're learning, and its next step. */
export async function getTargetLanguageCard(): Promise<DemoCriterionCard> {
  const [t, locale] = await Promise.all([getExtracted("marketing"), getAppLocale()]);
  const request = REQUESTS[getExampleTargetLanguage(locale)];

  return {
    example: t({
      description:
        "A suggestion on a language learner's sentence, on a public page. {from}, {to} and {end} are words in the language they're learning, left as they are.",
      message: "Swap “{from}” for “{to}”, and end with “{end}”.",
      values: { end: request.end, from: request.from, to: request.to },
    }),
    id: "request",
    name: t({
      description:
        "[writing-criterion] A criterion an example essay is graded on, on a public page: how well the language is used.",
      id: "exampleEssayCriterionLanguage",
      message: "Language",
    }),
    quote: request.quote,
    text: t({
      description:
        "A comment on a language learner's sentence on a public page: it's right, and a softer verb is more polite with a stranger.",
      message: "Clear and correct. With someone you don’t know, a softer verb sounds more polite.",
    }),
    title: t({
      description:
        "The title of a comment on a language learner's sentence, on a public page: ask more politely.",
      message: "Soften the request",
    }),
  };
}
