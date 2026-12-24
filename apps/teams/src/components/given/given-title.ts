import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { getLanguageName } from "@zoonk/utils/languages";
import { useExtracted } from "next-intl";

type Titled = {
  kind: string;
  language: string | null;
  title: string | null;
  words?: string | null;
};

/** A language's name in the reader's own. */
export function useLanguageName(): (language: string) => string {
  const locale = useAppLocale();
  return (language) => getLanguageName({ targetLanguage: language, userLanguage: locale });
}

/** What something given is called: a course's or a conversation's name, a language's, or what to do. */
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
