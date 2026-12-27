import "server-only";
import { type Course, db, isListedCourse } from "@zoonk/db";
import { AI_ORG_SLUG } from "@zoonk/utils/org";
import { MASTERY_LEVELS } from "../../library/courses/course-levels";
import { isWholeCourse } from "../../library/courses/whole-course";

export type RequestedPage = {
  /** Nothing is left to make: it's listed, its copy and art are there and no level is missing. */
  complete: boolean;
  id: string;
  language: string;
  /** Anyone can open it now. */
  open: boolean;
  slug: string;
  title: string;
};

function teachesEveryLevel(
  course: Pick<Course, "examBlueprintId" | "instrument" | "model" | "userId" | "visibility">,
  written: readonly { level: string }[],
): boolean {
  const levels = new Set(written.map((chapter) => chapter.level));

  return (
    course.examBlueprintId !== null ||
    isWholeCourse(course) ||
    MASTERY_LEVELS.every((level) => levels.has(level))
  );
}

/** The page people reach by this course: the one the catalog lists in its place, when it does. */
export async function readRequestedPage(courseId: string): Promise<RequestedPage | null> {
  const course = await db.query.courses.findFirst({
    where: { id: courseId, organization: { slug: AI_ORG_SLUG }, visibility: "public" },
    with: {
      courseChapters: { columns: { level: true } },
      organization: { with: { brandSite: { columns: { removedAt: true } } } },
    },
  });

  if (!course) {
    return null;
  }

  if (course.listedAsId) {
    return readRequestedPage(course.listedAsId);
  }

  return {
    complete:
      isListedCourse(course) &&
      // Code writes an instrument's page and draws its art.
      (course.instrument !== null ||
        (course.landingPage !== null &&
          // A language course shows its flag.
          (course.imageUrl !== null || course.targetLanguage !== null) &&
          teachesEveryLevel(course, course.courseChapters))),
    id: course.id,
    language: course.language,
    open: course.isPublished,
    slug: course.slug,
    title: course.title,
  };
}
