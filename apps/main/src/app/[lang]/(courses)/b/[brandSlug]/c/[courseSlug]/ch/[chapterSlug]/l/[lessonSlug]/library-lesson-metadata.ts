import "server-only";
import { type LibraryLessonRoute } from "@/data/catalog/resolve-catalog-route";
import { getCourseShareCardImage } from "@/lib/metadata/share-card-image";
import { type PageHead } from "@/lib/public/crawler-page";
import { getLessonUrls } from "@/lib/public/public-canonical";
import { getContentLocale } from "@zoonk/utils/locale";

/** Only the course's language is indexed, once the catalog lists it; a reused lesson's canonical URL is its home placement. */
export async function getLibraryLessonMetadata({
  lesson,
  locale,
  params,
  route,
}: {
  lesson: { description: string; title: string };
  locale: string;
  params: { brandSlug: string; courseSlug: string };
  route: LibraryLessonRoute;
}): Promise<PageHead> {
  const urls = await getLessonUrls({ params, route });

  return {
    alternates: { canonical: urls.canonical },
    description: lesson.description,
    openGraph: { images: [getCourseShareCardImage({ course: route.course, params })] },
    robots: {
      follow: true,
      index: route.isListed && getContentLocale(route.course.language) === locale,
    },
    title: `${lesson.title} - ${route.course.title}`,
  };
}
