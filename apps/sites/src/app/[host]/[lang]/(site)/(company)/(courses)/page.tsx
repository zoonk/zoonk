import { CoursesPage } from "@/components/courses-page";
import { getAcademyName } from "@/lib/academy-name";
import { getPublicPageMetadata } from "@/lib/public-page-metadata";
import { readSitePage } from "@/lib/site";
import { getRequestSite } from "@zoonk/core/brands/sites/get-site";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { type Metadata } from "next";

/** A page nobody has claimed is named by its company in the tab and nowhere else. */
export async function generateMetadata(): Promise<Metadata> {
  const site = await getRequestSite();

  if (!site?.claimed) {
    return {};
  }

  const locale = await getAppLocale();

  const [title, { page }] = await Promise.all([
    getAcademyName({ company: site.name, locale }),
    readSitePage(site),
  ]);

  return getPublicPageMetadata({
    description: page?.line ?? undefined,
    fullTitle: true,
    path: "/",
    site,
    title,
  });
}

export { CoursesPage as default };
