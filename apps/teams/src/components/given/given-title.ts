import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useExtracted } from "next-intl";

type Titled = {
  kind: string;
  language: string | null;
  title: string | null;
  words?: string | null;
};

/** What something given is called: a course's or a conversation's name, a language's, or what to do. */
export function useGivenTitle(): (given: Titled) => string {
  const t = useExtracted();
  const locale = useAppLocale();

  return ({ kind, language, title, words }) => {
    if (kind === "language" && language) {
      return new Intl.DisplayNames(locale, { type: "language" }).of(language) ?? language;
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
