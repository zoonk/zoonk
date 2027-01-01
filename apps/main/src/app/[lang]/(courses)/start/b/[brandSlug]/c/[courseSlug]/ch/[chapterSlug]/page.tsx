import { getLibraryChapterMetadata } from "@/app/[lang]/(courses)/b/[brandSlug]/c/[courseSlug]/ch/[chapterSlug]/library-chapter-metadata";
import { OpenChapter } from "@/app/[lang]/(courses)/b/[brandSlug]/c/[courseSlug]/ch/[chapterSlug]/open-chapter";
import { PublicPageSkeleton } from "@/components/public/public-page";
import { resolveChapterRoute } from "@/data/catalog/resolve-catalog-route";
import { START_PAGE_METADATA } from "@/lib/metadata/start-page-metadata";
import { getNotFoundMetadata } from "@zoonk/learner-web/components/errors/not-found-page";
import { type Metadata } from "next";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/start/b/[brandSlug]/c/[courseSlug]/ch/[chapterSlug]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang, ...routeParams } = await params;
  const route = await resolveChapterRoute(routeParams);

  return route.kind === "library"
    ? {
        ...(await getLibraryChapterMetadata({ locale: lang, params: routeParams, route })),
        ...START_PAGE_METADATA,
      }
    : getNotFoundMetadata();
}

async function StartChapter({ params }: Pick<Props, "params">) {
  return <OpenChapter at="start" params={await params} />;
}

export default function StartChapterPage({ params }: Props) {
  return (
    <Suspense fallback={<PublicPageSkeleton pathname="/courses" />}>
      <StartChapter params={params} />
    </Suspense>
  );
}
