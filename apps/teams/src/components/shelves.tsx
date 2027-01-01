import { type StickerName } from "@zoonk/learn/stickers/stickers";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { useExtracted } from "next-intl";

type Subject = { name: string; picture: StickerName };

export type SubjectShelf = {
  id: "customers" | "everyday" | "people";
  subjects: readonly Subject[];
  title: string;
};

export type ShelfLanguage = { language: SupportedLocale; name: string };

/** The subjects a company asks for most. Each is one we have, or write for whoever asks. */
export function useSubjectShelves(): SubjectShelf[] {
  const t = useExtracted();

  return [
    {
      id: "everyday",
      subjects: [
        { name: t("Excel for everyday work"), picture: "bar chart" },
        { name: t("Emails people answer"), picture: "envelope" },
        { name: t("Slides worth looking at"), picture: "laptop" },
        { name: t("Ask AI for the right thing"), picture: "microchip" },
        { name: t("Data without fear"), picture: "pie chart" },
        { name: t("Read a profit and loss report"), picture: "stock chart" },
      ],
      title: t({
        description:
          "Title over courses a company can give its people: Excel, emails, slides and the like.",
        message: "Everyday work",
      }),
    },
    {
      id: "customers",
      subjects: [
        { name: t("The first sales call"), picture: "handshake" },
        { name: t("Answer the phone"), picture: "telephone" },
        { name: t("When they ask for a discount"), picture: "price tag" },
        { name: t("Calm somebody who’s angry"), picture: "speech bubble" },
        { name: t("At the till"), picture: "cash register" },
        { name: t("Make them come back"), picture: "gift box" },
      ],
      title: t({
        description: "Title over courses for whoever sells to customers or answers them.",
        message: "With customers",
      }),
    },
    {
      id: "people",
      subjects: [
        { name: t("Your first month as a lead"), picture: "compass rose" },
        { name: t("Feedback that helps"), picture: "mirror" },
        { name: t("Interview fairly"), picture: "chair" },
        { name: t("Run a meeting people like"), picture: "meeting table" },
        { name: t("Say it to a whole room"), picture: "megaphone" },
        { name: t("When somebody has a hard week"), picture: "umbrella" },
      ],
      title: t({
        description: "Title over courses for whoever leads other people at work.",
        message: "Leading people",
      }),
    },
  ];
}

/** Each person learns at their own level. */
export function useShelfLanguages(): ShelfLanguage[] {
  const t = useExtracted();

  return [
    { language: "en", name: t("English for work") },
    { language: "es", name: t("Spanish for work") },
    { language: "pt", name: t("Portuguese for work") },
    { language: "fr", name: t("French for work") },
    { language: "de", name: t("German for work") },
  ];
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

export function useIdeasTitle(): string {
  const t = useExtracted();

  return t({
    description:
      "Title over subjects Zoonk has no course on yet and writes one for whoever asks, such as Excel for everyday work.",
    message: "We can write these",
  });
}
