import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { siteTag } from "../../cache/tags";
import { getLoadedPlayableLesson } from "../../lesson-player/get-playable-library-lesson";
import { type CompanyCourse, type LessonCover } from "./company-course";
import { findCompanyCourse, listCompanyCourses } from "./company-courses";
import { type CompanyLesson, type NextCompanyLesson } from "./contract";

export type PageLesson = Omit<CompanyLesson, "brand"> & {
  /** What the next lesson opens on, for a screen that gets it ready. */
  nextCover: LessonCover | null;
  /** The course's address in each language of the page. */
  slugs: Record<string, string>;
};

function findNext({
  course,
  courses,
  place,
}: {
  course: CompanyCourse;
  courses: readonly CompanyCourse[];
  place: number;
}): { next: NextCompanyLesson | null; nextCover: LessonCover | null } {
  const within = course.lessons[place];

  if (within) {
    return {
      next: { courseSlug: course.slug, place: place + 1, title: within.title },
      nextCover: null,
    };
  }

  const after = courses[courses.findIndex(({ id }) => id === course.id) + 1];

  return after
    ? { next: { courseSlug: after.slug, place: 1, title: after.title }, nextCover: after.cover }
    : { next: null, nextCover: null };
}

/**
 * A lesson on a company's page, live or not: whoever calls this checks that the reader may open the
 * page. Playing it takes no account, session or plan. Null when the page has no such lesson now.
 */
export async function getCompanyLesson({
  courseSlug,
  language,
  organizationId,
  place,
}: {
  courseSlug: string;
  language: string;
  organizationId: string;
  place: number;
}): Promise<PageLesson | null> {
  "use cache";
  cacheLife("catalog");
  cacheTag(siteTag(organizationId));

  const [found, courses] = await Promise.all([
    findCompanyCourse({ language, organizationId, slug: courseSlug }),
    listCompanyCourses({ language, organizationId }),
  ]);

  const listed = found?.course.lessons[place - 1];
  const loaded = listed ? await getLoadedPlayableLesson(listed.id) : null;

  if (!found || loaded?.result.status !== "ready") {
    return null;
  }

  const { course, slugs } = found;

  return {
    ...findNext({ course, courses, place }),
    course,
    lesson: loaded.result.lesson,
    place,
    slugs,
  };
}
