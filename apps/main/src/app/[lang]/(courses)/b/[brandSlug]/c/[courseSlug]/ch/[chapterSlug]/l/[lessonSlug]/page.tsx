import { getNotFoundMetadata } from "@/components/errors/not-found-page";
import { PublicNotFound } from "@/components/public/public-not-found";
import { resolveLessonRoute } from "@/data/catalog/resolve-catalog-route";
import { permanentRedirect } from "@/i18n/navigation";
import { MOVED_PAGE_METADATA } from "@/lib/metadata/moved-page";
import { getPublicLibraryLesson } from "@zoonk/core/library/lessons/get-public-library-lesson";
import { getSupportedLocaleFromLanguage } from "@zoonk/utils/locale";
import { type Metadata } from "next";
import { getLibraryLessonMetadata } from "./library-lesson-metadata";
import { LibraryLessonPage } from "./library-lesson-page";

type Props = PageProps<"/[lang]/b/[brandSlug]/c/[courseSlug]/ch/[chapterSlug]/l/[lessonSlug]">;

/**
 * Rendered whole on each request and never stored: most visits are a crawler's only visit to that
 * address, and storing a page costs several times what rendering it does. No `generateStaticParams`
 * keeps Next from storing it, and no boundary around its address keeps the page whole in its HTML,
 * where a boundary would hide it from crawlers that don't run scripts. Links prefetch it in full,
 * so a tap is still instant. The answer has started by the time the address is looked up, so a
 * missing or moved page answers 200 and tells search engines to leave it out.
 */
// oxlint-disable-next-line zoonk/no-instant-opt-out -- This page answers whole instead of streaming; see the comment above.
export const instant = false;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang, ...routeParams } = await params;
  const route = await resolveLessonRoute(routeParams);

  if (route.kind === "notFound") {
    return getNotFoundMetadata();
  }

  if (route.kind !== "library") {
    return MOVED_PAGE_METADATA;
  }

  return getLibraryLessonMetadata({ locale: lang, params: routeParams, route });
}

export default async function LessonPage({ params }: Props) {
  const { lang, ...routeParams } = await params;
  const locale = getSupportedLocaleFromLanguage(lang);
  const route = await resolveLessonRoute(routeParams);

  if (route.kind === "notFound") {
    return <PublicNotFound />;
  }

  if (route.kind === "redirect") {
    return permanentRedirect({ href: route.href, locale });
  }

  const lesson = await getPublicLibraryLesson({ lessonId: route.lesson.id });

  if (!lesson) {
    return <PublicNotFound />;
  }

  return <LibraryLessonPage lesson={lesson} locale={locale} params={routeParams} route={route} />;
}
