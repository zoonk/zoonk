import { getSiteLanguages } from "@/lib/site";
import { isCourse, listCourseLessons } from "@zoonk/core/brands/lessons/company-course";
import { listCompanyCourses } from "@zoonk/core/brands/lessons/company-courses";
import { listBrandOpenings } from "@zoonk/core/brands/openings/get-openings";
import { getRequestSite } from "@zoonk/core/brands/sites/get-site";
import { listSiteProducts } from "@zoonk/core/brands/sites/site-content";
import { getCourseHref, getLessonHref } from "@zoonk/learner-web/company/lesson-href";
import { getPathname } from "@zoonk/learner-web/i18n/navigation";
import { escapeHtml } from "@zoonk/utils/escape-html";

/** Every public page of a claimed company, in each language it offers, at its one address. */
export async function GET() {
  const site = await getRequestSite();

  if (!site?.claimed) {
    return new Response(null, { status: 404 });
  }

  const { organizationId } = site;
  const languages = getSiteLanguages(site);
  const [language = "en"] = languages;

  const [products, jobs, taught] = await Promise.all([
    listSiteProducts({ language, organizationId }),
    listBrandOpenings(site.slug),
    Promise.all(
      languages.map(async (locale) => {
        const courses = await listCompanyCourses({ language: locale, organizationId });
        return { courses: courses.filter(({ language: written }) => written === locale), locale };
      }),
    ),
  ]);

  const paths = [
    "/",
    ...(products.length > 0 ? ["/products"] : []),
    ...products.map((product) => `/products/${product.slug}`),
    ...(jobs?.length
      ? ["/jobs", ...jobs.flatMap(({ places }) => places.map(({ slug }) => `/jobs/${slug}`))]
      : []),
  ];

  // A lesson's address is its own in each language, and one listed in another's place is found there.
  const urls = taught.flatMap(({ courses, locale }) =>
    [
      ...paths,
      ...courses.flatMap((course) =>
        isCourse(course)
          ? [
              getCourseHref({ course, home: "" }),
              ...listCourseLessons(course).map(({ slug }) =>
                getLessonHref({ courseSlug: course.slug, home: "", lessonSlug: slug }),
              ),
            ]
          : [getCourseHref({ course, home: "" })],
      ),
    ].map((href) => `https://${site.canonicalHost}${getPathname({ href, locale })}`),
  );

  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...urls.map((url) => `<url><loc>${escapeHtml(url)}</loc></url>`),
    "</urlset>",
  ].join("\n");

  return new Response(xml, { headers: { "content-type": "application/xml; charset=utf-8" } });
}
