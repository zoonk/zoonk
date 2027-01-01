import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { siteTag } from "../../cache/tags";
import { getLoadedPlayableLesson } from "../../lesson-player/get-playable-library-lesson";
import { type CompanyCourse, type CoverPicture } from "./company-course";
import { type PlacedCourse, findCompanyCourse, listPlacedCourses } from "./company-courses";
import { type CompanyLesson, type NextCompanyLesson } from "./contract";

export type PageLesson = Omit<CompanyLesson, "brand"> & {
  /** The first one the next lesson shows, for the device to ask for before it's opened. */
  nextPicture: CoverPicture | null;
  slugs: Record<string, string>;
};

function findNext({
  course,
  courses,
  place,
}: {
  course: CompanyCourse;
  courses: readonly PlacedCourse[];
  place: number;
}): { next: NextCompanyLesson | null; nextPicture: CoverPicture | null } {
  const within = course.lessons[place];

  if (within) {
    return {
      next: { courseSlug: course.slug, place: place + 1, title: within.title },
      nextPicture: null,
    };
  }

  const after = courses[courses.findIndex(({ id }) => id === course.id) + 1];

  // Each product has its own people, so its last lesson leads back to the page.
  return after?.product.id === course.product.id
    ? {
        next: { courseSlug: after.slug, place: 1, title: after.title },
        nextPicture: after.firstPicture,
      }
    : { next: null, nextPicture: null };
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

  const [found, { listed: courses }] = await Promise.all([
    findCompanyCourse({ language, organizationId, slug: courseSlug }),
    listPlacedCourses({ language, organizationId }),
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
