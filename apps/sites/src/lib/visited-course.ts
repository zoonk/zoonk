import "server-only";
import { getAcademyCourse } from "@zoonk/core/brands/academy/get-academy";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { getCompanySite } from "./site";

/** The course at an address on a company's site, for whoever may open it. */
export async function readVisitedCourse(params: Promise<{ courseSlug: string }>) {
  const [{ courseSlug }, site, language] = await Promise.all([
    params,
    getCompanySite(),
    getAppLocale(),
  ]);

  const course = await getAcademyCourse({
    language,
    organizationId: site.organizationId,
    slug: courseSlug,
  });

  return { course, isHere: course?.slug === courseSlug && course.language === language, site };
}
