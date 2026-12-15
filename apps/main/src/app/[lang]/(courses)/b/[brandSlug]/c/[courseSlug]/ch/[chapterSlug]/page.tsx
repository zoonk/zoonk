import { getNotFoundMetadata } from "@/components/errors/not-found-page";
import { PublicNotFound } from "@/components/public/public-not-found";
import {
  type LibraryChapterRoute,
  resolveChapterRoute,
} from "@/data/catalog/resolve-catalog-route";
import { permanentRedirect } from "@/i18n/navigation";
import { MOVED_PAGE_METADATA } from "@/lib/metadata/moved-page";
import { getCourseShareCardImage } from "@/lib/metadata/share-card-image";
import { getChapterUrls } from "@/lib/public/public-canonical";
import { getContentLocale, getSupportedLocaleFromLanguage } from "@zoonk/utils/locale";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { LibraryChapterPage } from "./library-chapter-page";

type Props = PageProps<"/[lang]/b/[brandSlug]/c/[courseSlug]/ch/[chapterSlug]">;

/** Rendered whole on each request and never stored, as the lesson page under it explains. */
// oxlint-disable-next-line zoonk/no-instant-opt-out -- This page answers whole instead of streaming; see the lesson page.
export const instant = false;

/** Only the course's language is indexed, once the catalog lists it; a reused chapter's canonical URL is its home course. */
async function getLibraryChapterMetadata({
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

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang, ...routeParams } = await params;
  const route = await resolveChapterRoute(routeParams);

  if (route.kind === "notFound") {
    return getNotFoundMetadata();
  }

  if (route.kind !== "library") {
    return MOVED_PAGE_METADATA;
  }

  return getLibraryChapterMetadata({ locale: lang, params: routeParams, route });
}

export default async function ChapterPage({ params }: Props) {
  const { lang, ...routeParams } = await params;
  const locale = getSupportedLocaleFromLanguage(lang);
  const route = await resolveChapterRoute(routeParams);

  if (route.kind === "notFound") {
    return <PublicNotFound />;
  }

  if (route.kind === "redirect") {
    return permanentRedirect({ href: route.href, locale });
  }

  return <LibraryChapterPage locale={locale} params={routeParams} route={route} />;
}
