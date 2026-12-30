import "server-only";
import { findCompanyCourse } from "@zoonk/core/brands/lessons/company-courses";
import { getCompanyLesson } from "@zoonk/core/brands/lessons/get-company-lesson";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { getCompanySite } from "./site";

/** A few lessons that go in order, at their address on a company's site, for whoever may open it. */
export async function readVisitedCourse(params: Promise<{ courseSlug: string }>) {
  const [{ courseSlug }, site, language] = await Promise.all([
    params,
    getCompanySite(),
    getAppLocale(),
  ]);

  const { organizationId } = site;
  const found = await findCompanyCourse({ language, organizationId, slug: courseSlug });
  return { found, isHere: found?.course.slug === courseSlug, site };
}

/** A lesson, on the same rule. `place` is left out of the first one's address. */
export async function readVisitedLesson(params: Promise<{ courseSlug: string; place?: string }>) {
  const [{ courseSlug, place = "1" }, site, language] = await Promise.all([
    params,
    getCompanySite(),
    getAppLocale(),
  ]);

  const page = await getCompanyLesson({
    courseSlug,
    language,
    organizationId: site.organizationId,
    place: Number(place),
  });

  return { isHere: page?.course.slug === courseSlug, page, site };
}
