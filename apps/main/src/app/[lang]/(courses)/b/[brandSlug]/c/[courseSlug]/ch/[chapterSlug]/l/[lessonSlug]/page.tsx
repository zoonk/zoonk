import { PublicNotFound } from "@/components/public/public-not-found";
import { PublicPageSkeleton } from "@/components/public/public-page";
import { resolveLessonRoute } from "@/data/catalog/resolve-catalog-route";
import { getPublicLibraryLesson } from "@zoonk/core/library/lessons/get-public-library-lesson";
import {
  NotFoundPage,
  getNotFoundMetadata,
} from "@zoonk/learner-web/components/errors/not-found-page";
import { permanentRedirect } from "@zoonk/learner-web/i18n/navigation";
import { getSupportedLocaleFromLanguage } from "@zoonk/utils/locale";
import { type Metadata } from "next";
import { Suspense } from "react";
import { getLibraryLessonMetadata } from "./library-lesson-metadata";
import { LibraryLessonPage } from "./library-lesson-page";

type Props = PageProps<"/[lang]/b/[brandSlug]/c/[courseSlug]/ch/[chapterSlug]/l/[lessonSlug]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang, ...routeParams } = await params;
  const route = await resolveLessonRoute(routeParams);

  if (route.kind === "redirect") {
    return {};
  }

  const lesson =
    route.kind === "library" ? await getPublicLibraryLesson({ lessonId: route.lesson.id }) : null;

  return route.kind === "library" && lesson
    ? getLibraryLessonMetadata({ lesson, locale: lang, params: routeParams, route })
    : getNotFoundMetadata();
}

async function Lesson({ params }: Pick<Props, "params">) {
  const { lang, ...routeParams } = await params;
  const locale = getSupportedLocaleFromLanguage(lang);
  const route = await resolveLessonRoute(routeParams);

  if (route.kind === "redirect") {
    return permanentRedirect({ href: route.href, locale });
  }

  const lesson =
    route.kind === "library" ? await getPublicLibraryLesson({ lessonId: route.lesson.id }) : null;

  if (route.kind === "notFound" || !lesson) {
    return (
      <NotFoundPage>
        <PublicNotFound />
      </NotFoundPage>
    );
  }

  return <LibraryLessonPage lesson={lesson} locale={locale} params={routeParams} route={route} />;
}

/** Drawn on each visit, as a chapter is. */
export default function LessonPage({ params }: Props) {
  return (
    <Suspense fallback={<PublicPageSkeleton pathname="/courses" tone="sky" />}>
      <Lesson params={params} />
    </Suspense>
  );
}
