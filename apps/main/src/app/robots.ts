import { listSitemapCourses } from "@/data/sitemaps/courses";
import { type SitemapResource, getSitemapPageIds } from "@/data/sitemaps/sitemap-page-ids";
import { getCourseVariantRules } from "@/lib/metadata/course-variant-robots";
import { reportFailure } from "@zoonk/utils/logger";
import { SITE_URL } from "@zoonk/utils/url";
import { type MetadataRoute } from "next";

/** Google reads the first 500 KiB, and the sitemap lines come last. */
const COURSE_RULE_BYTE_LIMIT = 400_000;

function getSitemapUrls(resource: SitemapResource): string[] {
  return getSitemapPageIds(resource).map(
    (id) => `${SITE_URL}/sitemaps/${resource}/sitemap/${id}.xml`,
  );
}

/**
 * Search engines only find the sitemap pages robots.txt names. The lesson player stays out of
 * crawls: public lesson pages hold the indexable part.
 */
export default async function robots(): Promise<MetadataRoute.Robots> {
  const courses = await Promise.all(
    getSitemapPageIds("courses").map((page) => listSitemapCourses(page)),
  );

  const variants = getCourseVariantRules(courses.flat());
  const ruleBytes = Buffer.byteLength([...variants.allow, ...variants.disallow].join("\n"));

  if (ruleBytes > COURSE_RULE_BYTE_LIMIT) {
    reportFailure("robots.txt course rules near the size crawlers read", {
      details: { ruleBytes },
    });
  }

  return {
    rules: {
      allow: ["/", ...variants.allow],
      disallow: ["/auth/", "/learn/", "/*/learn/", "/login", "/*/login", ...variants.disallow],
      userAgent: "*",
    },
    sitemap: [
      `${SITE_URL}/sitemap.xml`,
      ...getSitemapUrls("courses"),
      ...getSitemapUrls("library-chapters"),
      ...getSitemapUrls("library-lessons"),
      ...getSitemapUrls("mind-maps"),
    ],
  };
}
