import { type SupportedLocale } from "@zoonk/utils/locale";
import { useExtracted } from "next-intl";

export type ShelfLanguage = { language: SupportedLocale; name: string };

/** The languages are there to give. Any other subject is one we'd write for whoever asks. */
export function useShelfKinds(): { ideas: string[]; languages: ShelfLanguage[] } {
  const t = useExtracted();

  return {
    ideas: [
      t("Emails people answer"),
      t("Slides worth looking at"),
      t("Excel for everyday work"),
      t("Read a profit and loss report"),
      t("Ask AI for the right thing"),
      t("Data without fear"),
      t("Your first month as a lead"),
      t("Feedback that helps"),
      t("Interview fairly"),
      t("Run a meeting people like"),
    ],
    languages: [
      { language: "en", name: t("English for work") },
      { language: "es", name: t("Spanish for work") },
    ],
  };
}

export function useIdeasTitle(): string {
  const t = useExtracted();

  return t({
    description:
      "Title over subjects Zoonk has no course on yet and writes one for whoever asks, such as Excel for everyday work.",
    message: "We can write these",
  });
}

export function useLanguagesTitle(): string {
  const t = useExtracted();

  return t({
    description:
      "[language-subject] Title over languages a company can give its people to learn, such as English for work.",
    id: "languagesToLearn",
    message: "Languages",
  });
}
