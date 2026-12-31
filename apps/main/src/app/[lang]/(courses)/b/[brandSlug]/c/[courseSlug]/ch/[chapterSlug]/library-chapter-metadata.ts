import "server-only";
import { type LibraryChapterRoute } from "@/data/catalog/resolve-catalog-route";
import { getCourseShareCardImage } from "@/lib/metadata/share-card-image";
import { getChapterUrls } from "@/lib/public/public-canonical";
import { getContentLocale } from "@zoonk/utils/locale";
import { type Metadata } from "next";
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
}): Promise<Metadata> {
  const contentLocale = getContentLocale(route.course.language);

  const t = await getExtracted({ locale: contentLocale ?? locale });

  const urls = await getChapterUrls({
    ...params,
    chapterId: route.chapter.id,
    chapterSlug: route.chapter.slug,
    language: route.course.language,
  });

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
