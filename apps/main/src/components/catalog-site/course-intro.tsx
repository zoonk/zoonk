import { Cast } from "@/components/marketing/poster-art";
import { getUsualWords } from "@/components/marketing/usual-words";
import { type LibraryCourseRoute } from "@/data/catalog/resolve-catalog-route";
import { parseCourseLandingPageContent } from "@zoonk/core/courses/course-landing-page";
import { FactSegments } from "@zoonk/ui/components/fact-segments";
import { Scene } from "@zoonk/ui/components/poster";
import { em } from "@zoonk/ui/components/poster-field";
import { getExtracted } from "next-intl/server";
import { type CourseKind } from "./course-kind";
import { PointsSection } from "./points-section";

type Course = LibraryCourseRoute["course"];
type Outline = LibraryCourseRoute["outline"];

/**
 * An exam's page says what the visitor gets ready for. Every other course stands on its title:
 * "Learn {course}" reads wrong for many titles in several of the ten languages (Polish and French
 * drop the verb in the app's own phrase), so no page builds a sentence around a title.
 */
export async function ExamTitle({ name }: { name: string }) {
  const t = await getExtracted("marketing");

  return t.rich({
    description:
      "The headline of an exam's course page. {exam} is the exam's name, such as “SAT” or “ENEM”. Say getting ready for it, never passing it: we don't promise a result. <em> marks the exam's name, drawn in the accent color.",
    message: "Get ready for the <em>{exam}</em>",
    values: { em, exam: name },
  });
}

/** Over a course's first lessons: how its usual alternative opens, then how this one does. */
export async function FirstLessonsTitle({ kind }: { kind: CourseKind }) {
  const usual = await getUsualWords();
  return kind === "language" ? usual.conversation : usual.watch;
}

/** What they can do after it and who it's for, as the course says them; nothing when it doesn't. */
export async function CourseFit({ course, kind }: { course: Course; kind: CourseKind }) {
  const t = await getExtracted("marketing");
  const content = parseCourseLandingPageContent(course.landingPage);

  if (!content) {
    return null;
  }

  return (
    <>
      {content.outcomes.length > 0 && (
        <PointsSection
          id="outcomes-title"
          points={content.outcomes}
          scene={
            <Scene height={600} phone={330}>
              <Cast at={[150, 90, 400, 4]} name="zu-proud" phone={[95, 20, 210, 4]} />
            </Scene>
          }
          title={t.rich({
            description:
              "On a course's page, over what the learner can do after it. <em> marks the part on its own line.",
            message: "Where it <em>gets you.</em>",
            values: { em },
          })}
          // A language's page has just been on the talking field.
          tone={kind === "language" ? "sky" : "mint"}
        />
      )}

      {content.audience.length > 0 && (
        <PointsSection
          flip
          id="audience-title"
          points={content.audience}
          scene={
            <Scene height={600} phone={300}>
              <Cast at={[-30, 200, 230, -6]} name="beep-happy" phone={[20, 70, 130, -6]} />
              <Cast at={[300, 210, 240, 7]} name="otto-happy" phone={[240, 80, 135, 7]} />
              <Cast
                at={[120, 90, 270, 0]}
                layer={3}
                name="noodle-happy"
                phone={[115, 10, 160, 0]}
              />
            </Scene>
          }
          title={t.rich({
            description:
              "On a course's page, over the kinds of people the course is for. <em> marks the part on its own line.",
            message: "Who <em>it’s for.</em>",
            values: { em },
          })}
          tone="peach"
        />
      )}
    </>
  );
}

/** Whom the course is written for, or for which country, when that tells it apart from another. */
export async function CourseFacts({ course, outline }: { course: Course; outline: Outline }) {
  const t = await getExtracted();
  const country = outline.contentCountry;
  const forProfessionals = course.audience === "practitioner";

  if (!country && !forProfessionals) {
    return null;
  }

  return (
    <p className="st-note st-cfacts">
      <FactSegments
        facts={[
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
