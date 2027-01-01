import ChapterPage from "@/app/[lang]/(courses)/b/[brandSlug]/c/[courseSlug]/ch/[chapterSlug]/page";
import { PublicPageSkeleton } from "@/components/public/public-page";
import { Suspense } from "react";

export { generateMetadata } from "@/app/[lang]/(courses)/b/[brandSlug]/c/[courseSlug]/ch/[chapterSlug]/page";

export default function ChapterCopyPage(
  props: PageProps<"/[lang]/copy/b/[brandSlug]/c/[courseSlug]/ch/[chapterSlug]">,
) {
  return (
    <Suspense fallback={<PublicPageSkeleton pathname="/courses" />}>
      <ChapterPage {...props} />
    </Suspense>
  );
}
