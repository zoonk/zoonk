import "server-only";
import { getAppLocale } from "@/i18n/locale";
import { getLocaleExampleSet } from "@/lib/public/examples/locale-example-sets";
import { type CertificateFacts } from "@zoonk/core/certificates/certificate-contract";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { getExtracted } from "next-intl/server";

const EARNED_ON = "2026-11-20";

/** The language the page's example learner moves abroad to speak: English in London, or Spanish in Mexico City. */
export function getExampleTargetLanguage(locale: SupportedLocale): "en" | "es" {
  return getLocaleExampleSet(locale).move === "london" ? "en" : "es";
}

/** The example learner's name, as a person in the page's country could be called. */
export async function getExampleLearnerName(): Promise<string> {
  const t = await getExtracted("marketing");

  return t({
    description:
      "An example learner's full name on a certificate on a public page: a common first and last name in your country, not a famous person.",
    message: "Sam Rivera",
  });
}

/** A course certificate and a language level's, as anyone with the link sees them. */
export async function getCertificateStory(
  kind: CertificateFacts["kind"],
): Promise<CertificateFacts> {
  const [t, locale, recipientName] = await Promise.all([
    getExtracted("marketing"),
    getAppLocale(),
    getExampleLearnerName(),
  ]);

  const common = {
    code: "K7QF-2M9X-HD4P",
    completedOn: EARNED_ON,
    courseId: null,
    language: locale,
    recipientName,
  };

  if (kind === "languageLevel") {
    return {
      ...common,
      canDo: [
        t({
          description:
            "Something a learner can do in a language, listed on an example certificate.",
          message: "Order food and ask about the menu",
        }),
        t({
          description:
            "Something a learner can do in a language, listed on an example certificate.",
          message: "Talk about your plans for the weekend",
        }),
        t({
          description:
            "Something a learner can do in a language, listed on an example certificate.",
          message: "Follow a conversation about everyday topics",
        }),
        t({
          description:
            "Something a learner can do in a language, listed on an example certificate.",
          message: "Write a short message to a friend",
        }),
      ],
      category: null,
      courseLevel: null,
      kind,
      lessonsStudied: 86,
      lessonsTestedOut: null,
      level: "B1",
      minutes: 1200,
      targetLanguage: getExampleTargetLanguage(locale),
      title: null,
      topics: [],
    };
  }

  return {
    ...common,
    canDo: [],
    category: null,
    courseLevel: "beginner",
    kind,
    lessonsStudied: 42,
    lessonsTestedOut: 6,
    level: null,
    minutes: 360,
    targetLanguage: null,
    title: t({
      description: "The title of an example course on a certificate on a public page.",
      message: "Data analysis with SQL",
    }),
    topics: [
      t({
        description: "A topic covered by an example course certificate on a public page.",
        message: "Filtering rows",
      }),
      t({
        description: "A topic covered by an example course certificate on a public page.",
        message: "Joining tables",
      }),
      t({
        description: "A topic covered by an example course certificate on a public page.",
        message: "Grouping and totals",
      }),
      t({
        description: "A topic covered by an example course certificate on a public page.",
        message: "Cleaning messy data",
      }),
    ],
  };
}
