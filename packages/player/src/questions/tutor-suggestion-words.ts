import {
  type LessonScreenSuggestion,
  type LessonTutorSuggestion,
} from "@zoonk/core/lesson-questions/contract";
import { DEFAULT_LOCALE, isValidLocale } from "@zoonk/utils/locale";
import { getExtracted } from "next-intl/server";

async function wordTutorSuggestionLabels(
  language: string,
): Promise<Record<LessonScreenSuggestion, string>> {
  const t = await getExtracted({
    locale: isValidLocale(language) ? language : DEFAULT_LOCALE,
    namespace: "tutorSuggestions",
  });

  return {
    comparison: t("Give me a comparison"),
    deeper: t("Explain in more detail"),
    example: t("Give me another example"),
    simpler: t("Explain it more simply"),
  };
}

export async function wordTutorSuggestions(language: string): Promise<LessonTutorSuggestion[]> {
  const words = await wordTutorSuggestionLabels(language);

  return [
    { id: "simpler", label: words.simpler },
    { id: "example", label: words.example },
    { id: "deeper", label: words.deeper },
    { id: "comparison", label: words.comparison },
  ];
}

/** The private questions use the same language as the shared ones, but never share their answers. */
export async function wordLessonTutor(language: string) {
  const locale = isValidLocale(language) ? language : DEFAULT_LOCALE;

  const [t, suggestions] = await Promise.all([
    getExtracted({ locale }),
    wordTutorSuggestions(language),
  ]);

  return {
    suggestions,
    walkThrough: t("Walk me through this answer"),
    why: t("Why am I studying this?"),
  };
}

export type LessonTutorWords = Awaited<ReturnType<typeof wordLessonTutor>>;

export async function wordTutorSuggestion({
  language,
  suggestion,
}: {
  language: string;
  suggestion: LessonScreenSuggestion;
}): Promise<string> {
  const words = await wordTutorSuggestionLabels(language);
  return words[suggestion];
}
