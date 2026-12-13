import { em } from "@/components/marketing/index-hero";
import { type LibraryCourseRoute } from "@/data/catalog/resolve-catalog-route";
import { parseCourseLandingPageContent } from "@zoonk/core/courses/course-landing-page";
import { FactSegments } from "@zoonk/learn/_components/task-meta";
import { CourseReleaseLabel } from "@zoonk/learn/course/course-release-label";
import { CheckIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";
import { CatalogMark } from "./catalog-mark";

type Course = LibraryCourseRoute["course"];
type Outline = LibraryCourseRoute["outline"];

/**
 * The headline by the case the page makes: an exam's page says what the visitor gets ready for;
 * every other course stands on its title, with its mark. "Learn {course}" reads wrong for many titles
 * in several of the ten languages (Polish and French drop the verb in the app's own phrase), so no
 * page builds a sentence around a title.
 */
export async function CourseTitle({ course }: { course: Course }) {
  const t = await getExtracted("marketing");

  if (course.format === "exam") {
    return t.rich({
      description:
        "The headline of an exam's course page. {exam} is the exam's name, such as “SAT” or “ENEM”. Say getting ready for it, never passing it: we don't promise a result. <em> marks the exam's name, drawn in the accent color.",
      message: "Get ready for the <em>{exam}</em>",
      values: { em, exam: course.title },
    });
  }

  return (
    <>
      <CatalogMark className="st-cmark-title" course={course} />
      {course.title}
    </>
  );
}

/** Who it's for and what they can do after it, as the course says them; nothing when it doesn't. */
export async function CourseFit({ course }: { course: Course }) {
  const t = await getExtracted("marketing");
  const content = parseCourseLandingPageContent(course.landingPage);

  if (!content || (content.audience.length === 0 && content.outcomes.length === 0)) {
    return null;
  }

  return (
    <section className="st-sec st-fit st-wrap st-grid">
      {content.audience.length > 0 && (
        <div className="st-fit-col">
          <h2 className="st-fit-title st-trim">{t("Who it's for")}</h2>
          <ul className="st-fit-list">
            {content.audience.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
      )}

      {content.outcomes.length > 0 && (
        <div className="st-fit-col" data-second={content.audience.length > 0 || undefined}>
          <h2 className="st-fit-title st-trim">{t("Where it gets you")}</h2>
          <ul className="st-fit-list">
            {content.outcomes.map((item) => (
              <li key={item}>
                <CheckIcon aria-hidden="true" className="st-fit-check" />
                {item}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

/** Whom the course is written for, or for which country, when that tells it apart from another. */
export async function CourseFacts({ course, outline }: { course: Course; outline: Outline }) {
  const t = await getExtracted();
  const country = outline.contentCountry;
  const forProfessionals = course.audience === "practitioner";

  if (!country && !forProfessionals && !outline.release) {
    return null;
  }

  return (
    <p className="st-note st-chero-facts">
      <FactSegments
        facts={[
          outline.release && {
            content: <CourseReleaseLabel release={outline.release} />,
            key: "release",
          },
          forProfessionals &&
            t({
              description:
                "Marks lessons or a course written for people who work in its field, such as doctors, beside another course with the same title for everyone.",
              message: "For professionals",
            }),
          country &&
            t({
              description:
                "{country} is a country's name. It always follows the colon, so it never needs an article or a case.",
              message: "Content country: {country}",
              values: { country: country.name },
            }),
        ]}
      />
    </p>
  );
}
