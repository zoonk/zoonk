import { getPublicPageMetadata } from "@/lib/public-page-metadata";
import { getCompanySite } from "@/lib/site";
import { type Metadata } from "next";

/** The same lessons as the home, narrowed, so search engines show that one. */
export async function generateMetadata(): Promise<Metadata> {
  const site = await getCompanySite();

  return {
    ...(await getPublicPageMetadata({ fullTitle: true, path: "/", site, title: site.name })),
    robots: { follow: site.claimed, index: false },
  };
}

export { CoursesPage as default } from "@/components/courses-page";
