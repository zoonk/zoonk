import { getCourseHref } from "@zoonk/learner-web/data/courses/course-href";
import { getPathname } from "@zoonk/learner-web/i18n/navigation";
import { SUPPORTED_LOCALES, getSupportedLocaleFromLanguage } from "@zoonk/utils/locale";

type IndexedCourse = { brandSlug: string; courseSlug: string; language: string };

/**
 * A course's pages open in every app language, but only its own language is indexed, and each of
 * the others is a render that stores nothing. So every language is closed for a brand's courses,
 * and a course opens in its own: the longer `Allow` wins (RFC 9309). A rule for each copy would
 * reach a crawler days after a new course's pages do. The languages are written out because some
 * crawlers don't read `/*`. Paths are percent-encoded, as crawlers compare them.
 */
export function getCourseVariantRules(courses: IndexedCourse[]): {
  allow: string[];
  disallow: string[];
} {
  const brands = [...new Set(courses.map((course) => course.brandSlug))];

  const originals = courses.map((course) => {
    const path = getCourseHref(course);
    const locale = getSupportedLocaleFromLanguage(course.language);
    return { canonical: encodeURI(getPathname({ href: path, locale })), href: encodeURI(path) };
  });

  const localized = originals.filter(({ canonical, href }) => canonical !== href);

  return {
    allow: localized.map(({ canonical }) => canonical),
    disallow: [
      ...brands.flatMap((brand) =>
        SUPPORTED_LOCALES.map((locale) => encodeURI(`/${locale}/b/${brand}/c/`)),
      ),
      ...localized.flatMap(({ href }) => [`${href}$`, `${href}/`]),
    ],
  };
}
