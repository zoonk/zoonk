import { DEFAULT_LOCALE, SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { getSlugLanguage } from "@zoonk/utils/string";

const COURSE_PAGE_PATH = new RegExp(
  `^/(?<locale>${SUPPORTED_LOCALES.join("|")})/(?<page>b/[^/]+/c/(?<course>[^/]+)(?:/ch/[^/]+(?:/l/[^/]+)?)?)/?$`,
  "u",
);

/**
 * A course, chapter or lesson page in an app language other than the course's own is a copy:
 * crawlers load each one about once per release and learners rarely, so storing it is wasted. It
 * renders from a route Next never stores. The slug names the course's language; when a renamed
 * slug misleads it, the page is the same and only whether it's stored changes.
 */
export function getCourseCopyPathname(resolved: string): string | null {
  const route = COURSE_PAGE_PATH.exec(resolved)?.groups;

  if (!route?.locale || !route.page || !route.course) {
    return null;
  }

  const language = getSlugLanguage(route.course, SUPPORTED_LOCALES) ?? DEFAULT_LOCALE;

  return language === route.locale ? null : `/${route.locale}/copy/${route.page}`;
}
