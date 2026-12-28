import { CoursesPage } from "@/components/courses-page";
import { getAcademyName } from "@/lib/academy-name";
import { getPublicPageMetadata } from "@/lib/public-page-metadata";
import { getCompanySite } from "@/lib/site";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { type Metadata } from "next";

/** The same courses as the home, narrowed, so search engines show that one. */
export async function generateMetadata(): Promise<Metadata> {
  const [site, locale] = await Promise.all([getCompanySite(), getAppLocale()]);

  return {
    ...(await getPublicPageMetadata({
      fullTitle: true,
      path: "/",
      site,
      title: await getAcademyName({ company: site.name, locale }),
    })),
    robots: { follow: site.claimed, index: false },
  };
}

export { CoursesPage as default };
