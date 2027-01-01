import { PublicNotFound } from "@/components/public/public-not-found";
import { resolveLessonRoute } from "@/data/catalog/resolve-catalog-route";
import { getLessonHref, getOpenHref } from "@/lib/public/public-hrefs";
import { getPublicLibraryLesson } from "@zoonk/core/library/lessons/get-public-library-lesson";
import { NotFoundPage } from "@zoonk/learner-web/components/errors/not-found-page";
import { permanentRedirect, redirect } from "@zoonk/learner-web/i18n/navigation";
import { getSupportedLocaleFromLanguage } from "@zoonk/utils/locale";
import { LibraryLessonPage } from "./library-lesson-page";

type Params = {
  brandSlug: string;
  chapterSlug: string;
  courseSlug: string;
  lang: string;
  lessonSlug: string;
};

function LessonNotFound() {
  return (
    <NotFoundPage>
      <PublicNotFound />
    </NotFoundPage>
  );
}

/**
 * A lesson at one of its two addresses. The public one is stored, so until the lesson is written it
 * sends to the start one: for now, never for good. The start one draws the page either way and never
 * sends back, since a stored public page can be older and the two would send a reader in circles.
 */
export async function OpenLesson({
  at,
  params: { lang, ...params },
}: {
  at: "public" | "start";
  params: Params;
}) {
  const locale = getSupportedLocaleFromLanguage(lang);
  const route = await resolveLessonRoute(params);

  if (route.kind === "notFound") {
    return <LessonNotFound />;
  }

  if (route.kind === "redirect") {
    return permanentRedirect({ href: route.href, locale });
  }

  const lesson = await getPublicLibraryLesson({ lessonId: route.lesson.id });

  if (!lesson) {
    return <LessonNotFound />;
  }

  const { isWritten } = lesson;

  // One redirect is stored for `/en/…` and for the address without a language, which would send a
  // reader who asked for English to their saved language.
  if (at === "public" && !isWritten) {
    return redirect({
      forcePrefix: true,
      href: getOpenHref({ href: getLessonHref(params), isWritten }),
      locale,
    });
  }

  return <LibraryLessonPage lesson={lesson} locale={locale} params={params} route={route} />;
}
