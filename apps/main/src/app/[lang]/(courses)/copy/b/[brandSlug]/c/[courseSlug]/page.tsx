import CoursePage from "@/app/[lang]/(courses)/b/[brandSlug]/c/[courseSlug]/page";
import { PublicPageSkeleton } from "@/components/public/public-page";
import { Suspense } from "react";

export { generateMetadata } from "@/app/[lang]/(courses)/b/[brandSlug]/c/[courseSlug]/page";

export default function CourseCopyPage(
  props: PageProps<"/[lang]/copy/b/[brandSlug]/c/[courseSlug]">,
) {
  return (
    <Suspense fallback={<PublicPageSkeleton pathname="/courses" />}>
      <CoursePage {...props} />
    </Suspense>
  );
}
