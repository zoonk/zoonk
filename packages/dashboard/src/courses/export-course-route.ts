import { exportCourse } from "@zoonk/core/brands/courses/export-course";
import { toSlug } from "@zoonk/utils/string";
import { toCourseFile } from "./course-file";

/** A course's lessons, for the team that owns them to keep, for `/api/dashboard/courses/[courseId]`. */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ courseId: string }> },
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
