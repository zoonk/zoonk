import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { getVarietyNameInSentence } from "@zoonk/utils/language-regions";
import { getLanguageName } from "@zoonk/utils/languages";
import { useExtracted } from "next-intl";

type Titled = {
  kind: string;
  language: string | null;
  title: string | null;
  words?: string | null;
};

export function useLanguageName(): (language: string) => string {
  const locale = useAppLocale();
  return (language) => getLanguageName({ targetLanguage: language, userLanguage: locale });
}

/** As it reads inside a sentence, which many languages write in lowercase: "en inglés". */
export function useLanguageInSentence(): (language: string) => string {
  const locale = useAppLocale();
  return (language) => getVarietyNameInSentence({ language, userLanguage: locale });
}

export function useGivenTitle(): (given: Titled) => string {
  const t = useExtracted();
  const nameOf = useLanguageName();

  return ({ kind, language, title, words }) => {
    if (kind === "language" && language) {
      return nameOf(language);
    }

    if (kind === "news" && title) {
      return t({
        description:
          "Something to read: a course somebody already took changed. {title} is the course.",
        message: "What changed: {title}",
        values: { title },
      });
    }

    return title ?? words ?? "";
  };
}
