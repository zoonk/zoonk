import "server-only";
import { type LibraryChapterRoute } from "@/data/catalog/resolve-catalog-route";
import { getCourseShareCardImage } from "@/lib/metadata/share-card-image";
import { type PageHead } from "@/lib/public/crawler-page";
import { getChapterUrls } from "@/lib/public/public-canonical";
import { getContentLocale } from "@zoonk/utils/locale";
import { getExtracted } from "next-intl/server";

/** Only the course's language is indexed, once the catalog lists it; a reused chapter's canonical URL is its home course. */
export async function getLibraryChapterMetadata({
  locale,
  params,
  route,
}: {
  locale: string;
  params: { brandSlug: string; courseSlug: string };
  route: LibraryChapterRoute;
}): Promise<PageHead> {
  const contentLocale = getContentLocale(route.course.language);

  const [t, urls] = await Promise.all([
    getExtracted({ locale: contentLocale ?? locale }),
    getChapterUrls({ params, route }),
  ]);

  return {
    alternates: { canonical: urls.canonical },
    description: route.chapter.description,
    openGraph: { images: [getCourseShareCardImage({ course: route.course, params })] },
    robots: { follow: true, index: route.isListed && contentLocale === locale },
    title: t("{chapter}: {course} course", {
      chapter: route.chapter.title,
      course: route.course.title,
    }),
  };
}
