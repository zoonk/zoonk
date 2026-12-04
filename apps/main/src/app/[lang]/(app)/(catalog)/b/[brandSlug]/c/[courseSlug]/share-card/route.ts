import { createCourseOpenGraphImage } from "@/lib/metadata/course-opengraph-image";

/**
 * Vercel bundles routes with the same limits into one function; a limit of the share cards' own
 * keeps sharp, `next/og` and their fonts out of the function the app's API routes run in. A crawler
 * gives up on a card long before it.
 */
export const maxDuration = 10;

export async function GET(
  _request: Request,
  { params }: RouteContext<"/[lang]/b/[brandSlug]/c/[courseSlug]/share-card">,
) {
  const { brandSlug, courseSlug } = await params;
  return createCourseOpenGraphImage({ brandSlug, courseSlug });
}
