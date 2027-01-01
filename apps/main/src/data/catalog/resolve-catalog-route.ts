import "server-only";
import { type CourseWithDetails, getCourse } from "@zoonk/core/courses/get-course-by-slug";
import { findKeptExamPage } from "@zoonk/core/courses/kept-exam-page";
import { inDefaultScript } from "@zoonk/core/language/reading-script/in-default-script";
import { getPublicCourseChapter } from "@zoonk/core/library/courses/course-chapters";
import {
  getLibraryCourse,
  getPublicLibraryCourse,
} from "@zoonk/core/library/courses/get-library-course";
import { findOutlineLesson } from "@zoonk/core/library/routes/find-outline-route";
import { decodeRouteParam } from "@zoonk/core/navigation/decode-route-param";
import { isListedCourse } from "@zoonk/db";
import { getCourseHref } from "@zoonk/learner-web/data/courses/course-href";
import { AI_ORG_SLUG } from "@zoonk/utils/org";

export type LibraryOutline = NonNullable<Awaited<ReturnType<typeof getLibraryCourse>>>;

type CourseParams = { brandSlug: string; courseSlug: string };
type ChapterParams = CourseParams & { chapterSlug: string };
type LessonParams = ChapterParams & { lessonSlug: string };

/** A page that is gone, or whose readers belong on another one. */
export type Missing =
  | { kind: "notFound" }
  | { href: ReturnType<typeof getCourseHref>; kind: "redirect" };

export type LibraryCourseRoute = {
  course: CourseWithDetails;
  isListed: boolean;
  kind: "library";
  outline: LibraryOutline;
};

type PlacedChapter = Extract<
  Awaited<ReturnType<typeof getPublicCourseChapter>>,
  { chapters: unknown }
>;

export type LibraryChapterRoute = Omit<LibraryCourseRoute, "outline"> & PlacedChapter;

export type LibraryLessonRoute = LibraryChapterRoute & {
  lesson: PlacedChapter["chapter"]["lessons"][number];
};

type CourseRoute = Missing | LibraryCourseRoute;
type ChapterRoute = Missing | LibraryChapterRoute;
type LessonRoute = Missing | LibraryLessonRoute;

export async function resolveCourseRoute(params: CourseParams): Promise<CourseRoute> {
  const course = await getCourse(params);

  if (!course) {
    return { kind: "notFound" };
  }

  const kept = await findKeptExamPage(course);

  if (kept) {
    return redirectToCourse({ brandSlug: kept.brandSlug, courseSlug: kept.slug });
  }

  // Only a company's academy can close after its outline was kept; Zoonk's own library never does.
  const outline =
    course.organization?.slug === AI_ORG_SLUG
      ? await getPublicLibraryCourse({ courseId: course.id })
      : await getLibraryCourse({ courseId: course.id });

  if (!outline) {
    return { kind: "notFound" };
  }

  return {
    course,
    isListed: isListedCourse(course),
    kind: "library",
    outline: inDefaultScript(outline, course.targetLanguage),
  };
}

/** Old links and search results to a page that moved, or to a missing chapter or lesson, keep working. */
function redirectToCourse(params: CourseParams): Missing {
  return { href: getCourseHref(params), kind: "redirect" };
}

export async function resolveChapterRoute(params: ChapterParams): Promise<ChapterRoute> {
  const course = await getCourse(params);

  if (!course) {
    return { kind: "notFound" };
  }

  const found = await getPublicCourseChapter({
    chapterSlug: decodeRouteParam(params.chapterSlug),
    courseId: course.id,
  });

  if (!found) {
    return { kind: "notFound" };
  }

  if (!found.chapter) {
    return redirectToCourse(params);
  }

  return {
    ...inDefaultScript(found, course.targetLanguage),
    course,
    isListed: isListedCourse(course),
    kind: "library",
  };
}

export async function resolveLessonRoute(params: LessonParams): Promise<LessonRoute> {
  const chapterRoute = await resolveChapterRoute(params);

  if (chapterRoute.kind !== "library") {
    return chapterRoute;
  }

  const lesson = findOutlineLesson({
    chapterId: chapterRoute.chapter.id,
    lessonSlug: decodeRouteParam(params.lessonSlug),
    lessons: chapterRoute.chapter.lessons,
  });

  if (!lesson) {
    return redirectToCourse(params);
  }

  return { ...chapterRoute, lesson };
}
