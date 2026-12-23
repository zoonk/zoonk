import { type PropName } from "@/lib/pieces";
import { LanguageFlag } from "@zoonk/ui/components/language-flag";
import { FIGURE_SIZE } from "@zoonk/ui/components/poster";
import { Field, Headline } from "@zoonk/ui/components/poster-field";
import { useExtracted } from "next-intl";

type Course = { art: { flag: string } | { prop: PropName }; name: string };

function useShelves(): { courses: Course[]; name: string }[] {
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

function CourseArt({ art }: { art: Course["art"] }) {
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

/** Some of our courses, by kind of work. */
export function CourseShelves() {
  const shelves = useShelves();

  return (
    <Field tone="paper">
      <div className="st-wrap st-room teams-shelves">
        {shelves.map(({ courses, name }) => (
          <section key={name}>
            <Headline size="small">{name}</Headline>
            <ul>
              {courses.map((course) => (
                <li key={course.name}>
                  {course.name}
                  <CourseArt art={course.art} />
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </Field>
  );
}
