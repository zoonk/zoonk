import LessonPage from "@/app/[lang]/(courses)/b/[brandSlug]/c/[courseSlug]/ch/[chapterSlug]/l/[lessonSlug]/page";
import { PublicPageSkeleton } from "@/components/public/public-page";
import { Suspense } from "react";

export { generateMetadata } from "@/app/[lang]/(courses)/b/[brandSlug]/c/[courseSlug]/ch/[chapterSlug]/l/[lessonSlug]/page";

export default function LessonCopyPage(
  props: PageProps<"/[lang]/copy/b/[brandSlug]/c/[courseSlug]/ch/[chapterSlug]/l/[lessonSlug]">,
) {
  return (
    <Suspense fallback={<PublicPageSkeleton pathname="/courses" />}>
      <LessonPage {...props} />
    </Suspense>
  );
}
