import { getChapterStaticParams } from "@/data/catalog/catalog-static-params";
import { resolveChapterRoute } from "@/data/catalog/resolve-catalog-route";
import { getNotFoundMetadata } from "@zoonk/learner-web/components/errors/not-found-page";
import { type Metadata } from "next";
import { getLibraryChapterMetadata } from "./library-chapter-metadata";
import { OpenChapter } from "./open-chapter";

type Props = PageProps<"/[lang]/b/[brandSlug]/c/[courseSlug]/ch/[chapterSlug]">;

export const ensureStatic = "navigation";

export const instant = { unstable_disableValidation: true };

export async function generateStaticParams({ params }: { params: { lang: string } }) {
  return getChapterStaticParams(params.lang);
}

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

/** Static and written whole before it's served, so a move is a real redirect. */
export default async function ChapterPage({ params }: Props) {
  return <OpenChapter at="public" params={await params} />;
}
