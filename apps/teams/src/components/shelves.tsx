import { type PropName } from "@/lib/pieces";
import { LanguageFlag } from "@zoonk/ui/components/language-flag";
import { FIGURE_SIZE } from "@zoonk/ui/components/poster";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { useExtracted } from "next-intl";

export type ShelfCourse = { art: { flag: SupportedLocale } | { prop: PropName }; name: string };
export type ShelfLanguage = { language: SupportedLocale; name: string };

export function useShelves(): { courses: ShelfCourse[]; name: string }[] {
  const t = useExtracted();

  return [
    {
      courses: [
        { art: { flag: "en" }, name: t("English for work") },
        { art: { flag: "es" }, name: t("Spanish for work") },
        { art: { prop: "creative-writing" }, name: t("Emails people answer") },
        { art: { prop: "graphic-design" }, name: t("Slides worth looking at") },
      ],
      name: t({
        description: "Over a shelf of courses for work: languages, emails and slides.",
        message: "Speak and write",
      }),
    },
    {
      courses: [
        { art: { prop: "laptop-chart" }, name: t("Excel for everyday work") },
        { art: { prop: "economics" }, name: t("Read a profit and loss report") },
        { art: { prop: "digital-circuits" }, name: t("Ask AI for the right thing") },
        { art: { prop: "data-science" }, name: t("Data without fear") },
      ],
      name: t({
        description: "Over a shelf of courses for work: spreadsheets, reports and data.",
        message: "Numbers and tools",
      }),
    },
    {
      courses: [
        { art: { prop: "management" }, name: t("Your first month as a lead") },
        { art: { prop: "psychology" }, name: t("Feedback that helps") },
        { art: { prop: "law" }, name: t("Interview fairly") },
        { art: { prop: "history" }, name: t("Run a meeting people like") },
      ],
      name: t({
        description: "Over a shelf of courses for whoever leads a team.",
        message: "Lead",
      }),
    },
  ];
}

/** The languages are there to give. Any other subject on the shelves is one we'd write for whoever asks. */
export function useShelfKinds(): { ideas: string[]; languages: ShelfLanguage[] } {
  const courses = useShelves().flatMap((shelf) => shelf.courses);

  return {
    ideas: courses.flatMap(({ art, name }) => ("prop" in art ? [name] : [])),
    languages: courses.flatMap(({ art, name }) =>
      "flag" in art ? [{ language: art.flag, name }] : [],
    ),
  };
}

export function CourseArt({ art }: { art: ShelfCourse["art"] }) {
  return "flag" in art ? (
    <LanguageFlag language={art.flag} />
  ) : (
    // oxlint-disable-next-line next/no-img-element -- A picture served as its own file, as a poster's are.
    <img
      alt=""
      decoding="async"
      height={FIGURE_SIZE}
      loading="lazy"
      src={`/marketing/props/${art.prop}.webp`}
      width={FIGURE_SIZE}
    />
  );
}
