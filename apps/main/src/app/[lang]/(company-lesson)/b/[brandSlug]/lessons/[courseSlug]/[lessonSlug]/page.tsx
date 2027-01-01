import { BrandLesson, getBrandLessonMetadata } from "@/components/brands/brand-lesson";
import { type Metadata } from "next";

type Props = PageProps<"/[lang]/b/[brandSlug]/lessons/[courseSlug]/[lessonSlug]">;

// copied-on-purpose: Next.js reads a route's settings from its own file.
export const ensureStatic = "navigation";
export const instant = { unstable_disableValidation: true };

/** A company changes its lessons any day, so each page is written on its first request. */
export { getCompanyLessonStaticParams as generateStaticParams } from "@/data/catalog/catalog-static-params";

export function generateMetadata({ params }: Props): Promise<Metadata> {
  return getBrandLessonMetadata(params);
}

export default function LessonPage({ params }: Props) {
  return <BrandLesson params={params} />;
}
