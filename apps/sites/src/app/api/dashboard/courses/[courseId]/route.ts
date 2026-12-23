import { toCourseFile } from "@/lib/dashboard/course-file";
import { exportCourse } from "@zoonk/core/brands/courses/export-course";
import { toSlug } from "@zoonk/utils/string";

/** A course's lessons, for the team that owns them to keep. */
export async function GET(
  _request: Request,
  { params }: RouteContext<"/api/dashboard/courses/[courseId]">,
) {
  const { courseId } = await params;
  const exported = await exportCourse({ courseId });

  if (exported.status !== "ready") {
    return new Response(null, { status: 404 });
  }

  const name = toSlug(exported.course.title) || "course";

  return new Response(toCourseFile(exported.course), {
    headers: {
      "cache-control": "private, no-store",
      "content-disposition": `attachment; filename="${name}.html"`,
      "content-security-policy": "default-src 'none'; img-src https:; style-src 'unsafe-inline'",
      "content-type": "text/html; charset=utf-8",
      "x-content-type-options": "nosniff",
    },
  });
}
