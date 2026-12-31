import { listSitemapCourses } from "@/data/sitemaps/courses";
import { type SitemapResource, getSitemapPageIds } from "@/data/sitemaps/sitemap-page-ids";
import { getCourseVariantRules } from "@/lib/metadata/course-variant-robots";
import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { reportFailure } from "@zoonk/utils/logger";
import { SITE_URL } from "@zoonk/utils/url";
import { type MetadataRoute } from "next";

/** Google reads the first 500 KiB (512,000 bytes); this leaves room for the sitemap lines, which come last. */
const RULE_BYTE_LIMIT = 500_000;

function getSitemapUrls(resource: SitemapResource): string[] {
  return getSitemapPageIds(resource).map(
    (id) => `${SITE_URL}/sitemaps/${resource}/sitemap/${id}.xml`,
  );
}

/** Each language's address written out, since some crawlers don't read `/*`. */
function inEveryLanguage(path: string): string[] {
  return [path, ...SUPPORTED_LOCALES.map((locale) => `/${locale}${path}`)];
}

/**
 * Search engines only find the sitemap pages robots.txt names. The lesson player stays out of
 * crawls: public lesson pages hold the indexable part. What starts something (a course, a lesson
 * nobody has asked for yet) is `noindex` and renders on every visit, so crawlers are told to skip it.
 */
export default async function robots(): Promise<MetadataRoute.Robots> {
  const courses = await Promise.all(
    getSitemapPageIds("courses").map((page) => listSitemapCourses(page)),
  );

  const variants = getCourseVariantRules(courses.flat());

  const disallow = [
    "/auth/",
    ...["/learn/", "/login", "/start/"].flatMap((path) => inEveryLanguage(path)),
    ...variants.disallow,
  ];

  const ruleBytes = Buffer.byteLength(
    [
      ...variants.allow.map((rule) => `Allow: ${rule}\n`),
      ...disallow.map((rule) => `Disallow: ${rule}\n`),
    ].join(""),
  );

  if (ruleBytes > RULE_BYTE_LIMIT) {
    reportFailure("robots.txt rules near the size crawlers read", { details: { ruleBytes } });
  }

  // Anything no rule matches is allowed, and a catch-all `Allow: /` first would end a first-match parser's search.
  return {
    rules: { allow: variants.allow, disallow, userAgent: "*" },
    sitemap: [
      `${SITE_URL}/sitemap.xml`,
      ...getSitemapUrls("courses"),
      ...getSitemapUrls("library-chapters"),
      ...getSitemapUrls("library-lessons"),
      ...getSitemapUrls("mind-maps"),
      ...getSitemapUrls("people"),
    ],
  };
}
