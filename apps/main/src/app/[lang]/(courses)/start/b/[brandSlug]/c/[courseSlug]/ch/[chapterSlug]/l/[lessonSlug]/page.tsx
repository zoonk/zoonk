import { getLibraryLessonMetadata } from "@/app/[lang]/(courses)/b/[brandSlug]/c/[courseSlug]/ch/[chapterSlug]/l/[lessonSlug]/library-lesson-metadata";
import { OpenLesson } from "@/app/[lang]/(courses)/b/[brandSlug]/c/[courseSlug]/ch/[chapterSlug]/l/[lessonSlug]/open-lesson";
import { PublicPageSkeleton } from "@/components/public/public-page";
import { resolveLessonRoute } from "@/data/catalog/resolve-catalog-route";
import { START_PAGE_METADATA } from "@/lib/metadata/start-page-metadata";
import { getNotFoundMetadata } from "@zoonk/learner-web/components/errors/not-found-page";
import { type Metadata } from "next";
import { Suspense } from "react";

type Props =
  PageProps<"/[lang]/start/b/[brandSlug]/c/[courseSlug]/ch/[chapterSlug]/l/[lessonSlug]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang, ...routeParams } = await params;
  const route = await resolveLessonRoute(routeParams);

  return route.kind === "library"
    ? {
        ...(await getLibraryLessonMetadata({ locale: lang, params: routeParams, route })),
        ...START_PAGE_METADATA,
      }
    : getNotFoundMetadata();
}

async function StartLesson({ params }: Pick<Props, "params">) {
  return <OpenLesson at="start" params={await params} />;
}

export default function StartLessonPage({ params }: Props) {
  return (
    <Suspense fallback={<PublicPageSkeleton pathname="/courses" />}>
      <StartLesson params={params} />
    </Suspense>
  );
}
