import "server-only";
import { type Course, db, isListedCourse } from "@zoonk/db";
import { AI_ORG_SLUG } from "@zoonk/utils/org";
import { MASTERY_LEVELS } from "../../library/courses/course-levels";
import { isWholeCourse } from "../../library/courses/whole-course";
import { getLessonGenerationStates } from "../../library/generation/lesson-generation-state";
import { listPageOpenings } from "../page-openings";

export type RequestedPage = {
  id: string;
  language: string;
  /**
   * What's left to make: the page's copy, art or a level, then the lessons people who start from it
   * open on. Null when it's whole.
   */
  missing: "lessons" | "page" | null;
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

/** A topic with no lesson outlined yet counts as one missing. */
async function hasOpeningLessons(course: Course): Promise<boolean> {
  if (course.instrument !== null) {
    return true;
  }

  const openings = await listPageOpenings(course);
  const lessonIds = openings.flatMap(({ lessonId }) => lessonId ?? []);
  const states = await getLessonGenerationStates(lessonIds);

  return (
    lessonIds.length > 0 &&
    lessonIds.length === openings.length &&
    lessonIds.every((id) => states.get(id)?.status === "ready")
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

  const isWhole =
    isListedCourse(course) &&
    // Code writes an instrument's page and draws its art.
    (course.instrument !== null ||
      (course.landingPage !== null &&
        // A language course shows its flag.
        (course.imageUrl !== null || course.targetLanguage !== null) &&
        teachesEveryLevel(course, course.courseChapters)));

  const missing = isWhole && !(await hasOpeningLessons(course)) ? "lessons" : null;

  return {
    id: course.id,
    language: course.language,
    missing: isWhole ? missing : "page",
    open: course.isPublished,
    slug: course.slug,
    title: course.title,
  };
}
