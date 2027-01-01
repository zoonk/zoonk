import CoursePage from "@/app/[lang]/(courses)/b/[brandSlug]/c/[courseSlug]/page";
import { CatalogPageSkeleton } from "@/components/catalog-site/catalog-hero";
import { CourseSceneSkeleton } from "@/components/catalog-site/course-scene";
import { Suspense } from "react";

export { generateMetadata } from "@/app/[lang]/(courses)/b/[brandSlug]/c/[courseSlug]/page";

function CoursePageSkeleton() {
  return (
    <CatalogPageSkeleton
      crumbs={["w-16", "w-24"]}
      fit="short"
      scene={<CourseSceneSkeleton cast="zu-wow" />}
    />
  );
}

export default function CourseCopyPage(
  props: PageProps<"/[lang]/copy/b/[brandSlug]/c/[courseSlug]">,
) {
  return (
    <Suspense fallback={<CoursePageSkeleton />}>
      <CoursePage {...props} />
    </Suspense>
  );
}
