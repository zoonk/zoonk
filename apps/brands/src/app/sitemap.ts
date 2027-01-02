import { DOC_SLUGS } from "@/docs/slugs";
import { PAGES, getAlternates } from "@/lib/alternates";
import { getDocPath } from "@zoonk/ui/lib/site-docs";
import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { listSitemapPages } from "@zoonk/utils/page-alternates";
import { BRANDS_URL } from "@zoonk/utils/url";
import { type MetadataRoute } from "next";

export default function sitemap(): MetadataRoute.Sitemap {
  const docs = DOC_SLUGS.map((slug) => ({ url: new URL(getDocPath(slug), BRANDS_URL).toString() }));

  const pages = listSitemapPages({ getAlternates, locales: SUPPORTED_LOCALES, pages: PAGES });

  return [...pages, ...docs];
}
