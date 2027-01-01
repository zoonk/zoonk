import { PublicNotFound } from "@/components/public/public-not-found";
import { resolveChapterRoute } from "@/data/catalog/resolve-catalog-route";
import { getChapterHref, getOpenHref } from "@/lib/public/public-hrefs";
import { NotFoundPage } from "@zoonk/learner-web/components/errors/not-found-page";
import { permanentRedirect, redirect } from "@zoonk/learner-web/i18n/navigation";
import { getSupportedLocaleFromLanguage } from "@zoonk/utils/locale";
import { LibraryChapterPage } from "./library-chapter-page";

type Params = { brandSlug: string; chapterSlug: string; courseSlug: string; lang: string };

/**
 * A chapter at one of its two addresses. The public one is stored, so until a lesson is written it
 * sends to the start one: for now, never for good. The start one draws the page either way and never
 * sends back, since a stored public page can be older and the two would send a reader in circles.
 */
export async function OpenChapter({
  at,
  params: { lang, ...params },
}: {
  at: "public" | "start";
  params: Params;
}) {
  const locale = getSupportedLocaleFromLanguage(lang);
  const route = await resolveChapterRoute(params);

  if (route.kind === "notFound") {
    return (
      <NotFoundPage>
        <PublicNotFound />
      </NotFoundPage>
    );
  }

  if (route.kind === "redirect") {
    return permanentRedirect({ href: route.href, locale });
  }

  const { isWritten } = route.chapter;

  // One redirect is stored for `/en/…` and for the address without a language, which would send a
  // reader who asked for English to their saved language.
  if (at === "public" && !isWritten) {
    return redirect({
      forcePrefix: true,
      href: getOpenHref({ href: getChapterHref(params), isWritten }),
      locale,
    });
  }

  return <LibraryChapterPage params={params} route={route} />;
}
