import { getPublicPageMetadata } from "@/lib/public-page-metadata";
import { readSitePage } from "@/lib/site";
import { getRequestSite } from "@zoonk/core/brands/sites/get-site";
import { type Metadata } from "next";

/** A page nobody has claimed is named by its company in the tab and nowhere else. */
export async function generateMetadata(): Promise<Metadata> {
  const site = await getRequestSite();

  if (!site?.claimed) {
    return {};
  }

  const { page } = await readSitePage(site);

  return getPublicPageMetadata({
    description: page?.line ?? undefined,
    fullTitle: true,
    path: "/",
    site,
    title: site.name,
  });
}

export { CoursesPage as default } from "@/components/courses-page";
