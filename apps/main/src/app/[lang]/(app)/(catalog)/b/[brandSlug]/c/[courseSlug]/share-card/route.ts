import { createCourseOpenGraphImage } from "@/lib/metadata/course-opengraph-image";

export async function GET(
  _request: Request,
  { params }: RouteContext<"/[lang]/b/[brandSlug]/c/[courseSlug]/share-card">,
) {
  const { brandSlug, courseSlug } = await params;
  return createCourseOpenGraphImage({ brandSlug, courseSlug });
}
