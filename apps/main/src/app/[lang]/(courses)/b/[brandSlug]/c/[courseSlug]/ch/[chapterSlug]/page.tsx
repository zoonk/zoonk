import { CatalogPageSkeleton } from "@/components/catalog-site/catalog-hero";
import { CourseSceneSkeleton } from "@/components/catalog-site/course-scene";
import { PublicNotFound } from "@/components/public/public-not-found";
import { resolveChapterRoute } from "@/data/catalog/resolve-catalog-route";
import {
  NotFoundPage,
  getNotFoundMetadata,
} from "@zoonk/learner-web/components/errors/not-found-page";
import { permanentRedirect } from "@zoonk/learner-web/i18n/navigation";
import { getSupportedLocaleFromLanguage } from "@zoonk/utils/locale";
import { type Metadata } from "next";
import { Suspense } from "react";
import { getLibraryChapterMetadata } from "./library-chapter-metadata";
import { LibraryChapterPage } from "./library-chapter-page";

type Props = PageProps<"/[lang]/b/[brandSlug]/c/[courseSlug]/ch/[chapterSlug]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang, ...routeParams } = await params;
  const route = await resolveChapterRoute(routeParams);

  if (route.kind === "notFound") {
    return getNotFoundMetadata();
  }

  if (route.kind !== "library") {
    return {};
  }

  return getLibraryChapterMetadata({ locale: lang, params: routeParams, route });
}

async function Chapter({ params }: Pick<Props, "params">) {
  const { lang, ...routeParams } = await params;
  const locale = getSupportedLocaleFromLanguage(lang);
  const route = await resolveChapterRoute(routeParams);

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

  return <LibraryChapterPage params={routeParams} route={route} />;
}

function ChapterPageSkeleton() {
  return (
    <CatalogPageSkeleton
      crumbs={["w-36", "w-20"]}
      fit="medium"
      scene={<CourseSceneSkeleton cast="zu-happy" />}
    />
  );
}

/** Drawn on each visit: there are too many chapters and lessons for one to be opened twice between releases. */
export default function ChapterPage({ params }: Props) {
  return (
    <Suspense fallback={<ChapterPageSkeleton />}>
      <Chapter params={params} />
    </Suspense>
  );
}
