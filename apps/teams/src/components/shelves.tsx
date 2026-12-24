import { type PropName } from "@/lib/pieces";
import { LanguageFlag } from "@zoonk/ui/components/language-flag";
import { FIGURE_SIZE } from "@zoonk/ui/components/poster";
import { useExtracted } from "next-intl";

export type ShelfCourse = { art: { flag: string } | { prop: PropName }; name: string };

/** Our courses by kind of work. The public page and the one inside a company show the same. */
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

/** One or two of each shelf, for a page that has other things on it. */
export function useFirstShelf(): ShelfCourse[] {
  const [speaking, numbers, leading] = useShelves().map(({ courses }) => courses);
  const [english] = speaking ?? [];
  const [sheets, , ai] = numbers ?? [];
  const [lead] = leading ?? [];
  return [sheets, english, lead, ai].filter((course) => course !== undefined);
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
