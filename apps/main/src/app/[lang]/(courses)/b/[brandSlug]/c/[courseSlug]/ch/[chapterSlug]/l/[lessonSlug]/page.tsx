import { getLessonStaticParams } from "@/data/catalog/catalog-static-params";
import { resolveLessonRoute } from "@/data/catalog/resolve-catalog-route";
import { getNotFoundMetadata } from "@zoonk/learner-web/components/errors/not-found-page";
import { type Metadata } from "next";
import { getLibraryLessonMetadata } from "./library-lesson-metadata";
import { OpenLesson } from "./open-lesson";

type Props = PageProps<"/[lang]/b/[brandSlug]/c/[courseSlug]/ch/[chapterSlug]/l/[lessonSlug]">;

export const ensureStatic = "navigation";

export const instant = { unstable_disableValidation: true };

export async function generateStaticParams({ params }: { params: { lang: string } }) {
  return getLessonStaticParams(params.lang);
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang, ...routeParams } = await params;
  const route = await resolveLessonRoute(routeParams);

  if (route.kind === "notFound") {
    return getNotFoundMetadata();
  }

  if (route.kind !== "library") {
    return {};
  }

  return getLibraryLessonMetadata({ locale: lang, params: routeParams, route });
}

export default async function LessonPage({ params }: Props) {
  return <OpenLesson at="public" params={await params} />;
}
