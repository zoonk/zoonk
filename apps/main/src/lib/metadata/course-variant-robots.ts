import { getCourseHref } from "@zoonk/learner-web/data/courses/course-href";
import { getPathname } from "@zoonk/learner-web/i18n/navigation";
import { getSupportedLocaleFromLanguage } from "@zoonk/utils/locale";

type IndexedCourse = { brandSlug: string; courseSlug: string; language: string };

/**
 * A course's pages open in every app language, but only its own language is indexed; the others
 * name it as canonical. Crawlers following the footer's language links fetched those copies nine
 * times over, each one a render. These rules keep crawlers on the course's own language: `/*`
 * covers every locale prefix, and the longer `Allow` wins for the course's own one (RFC 9309). A
 * parser without wildcards matches neither and crawls as before.
 * Paths are percent-encoded, as crawlers compare them.
 */
export function getCourseVariantRules(courses: IndexedCourse[]): {
  allow: string[];
  disallow: string[];
} {
  const rules = courses.map((course) => {
    const path = getCourseHref(course);
    const locale = getSupportedLocaleFromLanguage(course.language);
    const href = encodeURI(path);
    const canonical = encodeURI(getPathname({ href: path, locale }));
    const prefixed = [`/*${href}$`, `/*${href}/`];

    if (canonical === href) {
      return { allow: [], disallow: prefixed };
    }

    return {
      allow: [`${canonical}$`, `${canonical}/`],
      disallow: [...prefixed, `${href}$`, `${href}/`],
    };
  });

  return {
    allow: rules.flatMap((rule) => rule.allow),
    disallow: rules.flatMap((rule) => rule.disallow),
  };
}
