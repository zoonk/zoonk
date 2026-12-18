import {
  type LearnedSuggestionKind,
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

/** The fourth suggestion when the learner, or people on this kind of screen, often ask one thing. */
export async function wordLearnedSuggestion({
  kind,
  language,
  term,
}: {
  kind: LearnedSuggestionKind;
  language: string;
  term: string | null;
}): Promise<string> {
  const t = await getExtracted({
    locale: isValidLocale(language) ? language : DEFAULT_LOCALE,
    namespace: "tutorSuggestions",
  });

  if (term) {
    const words = {
      codeExample: t("Show me {term} in code", { term }),
      confirm: t("Check that I understood {term}", { term }),
      define: t("What does {term} mean?", { term }),
      difference: t("How is {term} different from similar ideas?", { term }),
      onExam: t("How does {term} show up on the exam?", { term }),
      remember: t("How do I remember {term}?", { term }),
      steps: t("Show me {term} step by step", { term }),
      table: t("Show {term} as a table", { term }),
      why: t("Why is {term} like this?", { term }),
    } satisfies Record<LearnedSuggestionKind, string>;

    return words[kind];
  }

  const words = {
    codeExample: t("Show me this in code"),
    confirm: t("Check that I understood this"),
    define: t("What does this mean?"),
    difference: t("How is this different from similar ideas?"),
    onExam: t("How does this show up on the exam?"),
    remember: t("How do I remember this?"),
    steps: t("Show me this step by step"),
    table: t("Show it as a table"),
    why: t("Why is it like this?"),
  } satisfies Record<LearnedSuggestionKind, string>;

  return words[kind];
}
