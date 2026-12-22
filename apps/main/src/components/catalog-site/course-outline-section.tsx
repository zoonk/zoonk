import { Field, Headline } from "@/components/marketing/poster-field";
import { type LibraryCourseRoute } from "@/data/catalog/resolve-catalog-route";
import { getCoursePromise } from "@zoonk/core/courses/course-landing-page";
import { FactSegments } from "@zoonk/learn/_components/task-meta";
import { getExtracted } from "next-intl/server";
import { type CourseKind } from "./course-kind";
import { COURSE_OUTLINE_ID, CourseOutline } from "./course-outline";
import { type CourseTone } from "./course-tone";

type Params = { brandSlug: string; courseSlug: string };
type Course = LibraryCourseRoute["course"];
type Outline = LibraryCourseRoute["outline"];

/** The course's description where it says more than the promise under its headline. */
function getOwnDescription(course: Course): string | null {
  return course.description === getCoursePromise(course) ? null : course.description;
}

/** What the course covers: every chapter and lesson, or for a course with no lessons yet its description. */
export async function CourseOutlineSection({
  areas,
  course,
  kind,
  outline,
  params,
  tone,
}: {
  areas: ReadonlyMap<string, string> | null;
  course: Course;
  kind: CourseKind;
  outline: Outline;
  params: Params;
  tone: CourseTone;
}) {
  const [t, tMarketing] = await Promise.all([getExtracted(), getExtracted("marketing")]);
  const description = getOwnDescription(course);

  if (kind === "new" && !description) {
    return null;
  }

  const chapters = outline.levels.flatMap((band) => band.chapters);
  const lessons = chapters.reduce((sum, chapter) => sum + chapter.lessons.length, 0);

  const titles: Record<CourseKind, string> = {
    course: tMarketing("The whole course"),
    exam: tMarketing("What’s on the test"),
    instrument: tMarketing("The whole course"),
    language: tMarketing("The whole course"),
    new: tMarketing("What it covers"),
  };

  return (
    <Field aria-labelledby="outline-title" id={COURSE_OUTLINE_ID} tone="paper">
      <div className="st-wrap st-room st-whole">
        <div className="st-whole-words">
          <Headline id="outline-title" size="small">
            {titles[kind]}
          </Headline>
          <p className="st-note">
            {kind === "new" ? (
              tMarketing("Lessons are written when you build your plan")
            ) : (
              <FactSegments
                facts={[
                  t("{count, plural, one {# chapter} other {# chapters}}", {
                    count: chapters.length,
                  }),
                  t("{count, plural, one {# lesson} other {# lessons}}", { count: lessons }),
                ]}
              />
            )}
          </p>
        </div>

        <div>
          {description && <p className="st-lead st-whole-lead">{description}</p>}

          {kind !== "new" && (
            <CourseOutline
              areas={areas}
              courseId={course.id}
              format={course.format}
              outline={outline}
              {...params}
              tone={tone}
            />
          )}
        </div>
      </div>
    </Field>
  );
}
