import { type LibraryCourseRoute } from "@/data/catalog/resolve-catalog-route";
import { getLibraryOutlineStats } from "@/lib/public/library-outline";
import { getTotalDurationLabel } from "@/lib/public/public-labels";
import { getCoursePromise } from "@zoonk/core/courses/course-landing-page";
import { FactSegments } from "@zoonk/learn/_components/task-meta";
import { getExtracted } from "next-intl/server";
import { type CourseKind } from "./course-kind";
import { COURSE_OUTLINE_ID, CourseOutline } from "./course-outline";

type Params = { brandSlug: string; courseSlug: string };
type Course = LibraryCourseRoute["course"];
type Outline = LibraryCourseRoute["outline"];

/** The course's description where it says more than the promise under its headline. */
function getOwnDescription(course: Course): string | null {
  return course.description === getCoursePromise(course) ? null : course.description;
}

/** A course with no lessons yet has only its description to show as what it covers. */
export function hasOutlineSection({ course, kind }: { course: Course; kind: CourseKind }): boolean {
  return kind !== "new" || getOwnDescription(course) !== null;
}

/** What the course covers: every chapter and lesson, or for a course with no lessons yet its description. */
export async function CourseOutlineSection({
  areas,
  course,
  kind,
  outline,
  params,
}: {
  areas: ReadonlyMap<string, string> | null;
  course: Course;
  kind: CourseKind;
  outline: Outline;
  params: Params;
}) {
  const [t, tMarketing] = await Promise.all([getExtracted(), getExtracted("marketing")]);
  const stats = getLibraryOutlineStats(outline);
  const duration = await getTotalDurationLabel(stats.totalMinutes);
  const description = getOwnDescription(course);

  const titles: Record<CourseKind, string> = {
    course: tMarketing("The whole course"),
    exam: tMarketing("What's on the test"),
    language: tMarketing("The whole course"),
    new: tMarketing("What it covers"),
  };

  return (
    <section aria-labelledby="outline-title" className="st-sec st-wrap" id={COURSE_OUTLINE_ID}>
      <div className="st-ohead">
        <h2 className="st-h2 st-trim" id="outline-title">
          {titles[kind]}
        </h2>
        <p className="st-gline st-ohead-facts st-trim">
          {kind === "new" ? (
            tMarketing("Lessons are written when you build your plan")
          ) : (
            <FactSegments
              facts={[
                t("{count, plural, one {# chapter} other {# chapters}}", {
                  count: stats.chapterCount,
                }),
                t("{count, plural, one {# lesson} other {# lessons}}", {
                  count: stats.lessonCount,
                }),
                duration,
              ]}
            />
          )}
        </p>
      </div>

      {description && <p className="st-lead st-odesc">{description}</p>}

      {kind !== "new" && (
        <CourseOutline areas={areas} format={course.format} outline={outline} params={params} />
      )}
    </section>
  );
}
