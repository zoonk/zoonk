import { getSitemapPageIds } from "@/data/sitemaps/sitemap-page-ids";
import { warnIfSitemapPageIsFull } from "@/data/sitemaps/sitemap-pages";
import { getLocalizedUrl } from "@/lib/metadata/localized-url";
import { listSearchablePeople } from "@zoonk/core/people/public/list-searchable-people";
import { getPersonHref } from "@zoonk/learner-web/people/person-href";
import { type MetadataRoute } from "next";

/** One more than a sitemap holds, so a full one is noticed. */
const LIMIT = 50_001;

export function generateSitemaps() {
  return getSitemapPageIds("people").map((id) => ({ id }));
}

export default async function sitemap(props: {
  id: Promise<string>;
}): Promise<MetadataRoute.Sitemap> {
  const page = Number(await props.id);
  const people = await listSearchablePeople({ limit: LIMIT });
  warnIfSitemapPageIsFull({ page, resource: "people", rows: people.length });

  return people.map(({ language, updatedAt, username }) => ({
    lastModified: updatedAt,
    url: getLocalizedUrl({ href: getPersonHref(username), language }),
  }));
}
