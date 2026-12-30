import "server-only";
import { getLoadedPlayableLesson } from "../../lesson-player/get-playable-library-lesson";
import { brandSummarySchema } from "../directory/contract";
import { getBrandProfile } from "../directory/get-brand-profile";
import { type CompanyCourse } from "./company-course";
import { findCompanyCourse, listCompanyCourses } from "./company-courses";
import { type CompanyLesson, type NextCompanyLesson } from "./contract";

function findNext({
  course,
  courses,
  place,
}: {
  course: CompanyCourse;
  courses: readonly CompanyCourse[];
  place: number;
}): NextCompanyLesson | null {
  const within = course.lessons[place];

  if (within) {
    return { courseSlug: course.slug, place: place + 1, title: within.title };
  }

  const after = courses[courses.findIndex(({ id }) => id === course.id) + 1];
  return after ? { courseSlug: after.slug, place: 1, title: after.title } : null;
}

/**
 * A lesson on a company's page, for anyone who opens its address: no account, session or plan.
 * Null when the company has no such lesson on its page now.
 */
export async function getCompanyLesson({
  brandSlug,
  courseSlug,
  language,
  place,
}: {
  brandSlug: string;
  courseSlug: string;
  language: string;
  place: number;
}): Promise<(CompanyLesson & { slugs: Record<string, string> }) | null> {
  const brand = await getBrandProfile({ brandSlug, language });

  if (!brand?.isClaimed) {
    return null;
  }

  const [found, courses] = await Promise.all([
    findCompanyCourse({ language, organizationId: brand.id, slug: courseSlug }),
    listCompanyCourses({ language, organizationId: brand.id }),
  ]);

  const listed = found?.course.lessons[place - 1];
  const loaded = listed ? await getLoadedPlayableLesson(listed.id) : null;

  if (!found || loaded?.result.status !== "ready") {
    return null;
  }

  const { course, slugs } = found;

  return {
    brand: brandSummarySchema.parse(brand),
    course,
    lesson: loaded.result.lesson,
    next: findNext({ course, courses, place }),
    place,
    slugs,
  };
}
