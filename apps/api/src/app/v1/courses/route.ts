import { errors } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { toCatalogCourse } from "@/lib/catalog-responses";
import { courseListQuerySchema } from "@/lib/openapi/schemas/courses";
import { createPaginatedResponse, decodeCursor } from "@/lib/pagination";
import { readQueryParams } from "@/lib/request-input";
import { listCoursesPage } from "@zoonk/core/courses/list-courses";
import { NextResponse } from "next/server";

type CoursePage = Awaited<ReturnType<typeof listCoursesPage>>;

function toCoursePageResponse({ offset, page }: { offset: number; page: CoursePage }) {
  return createPaginatedResponse({
    hasMore: page.hasMore,
    items: page.courses.map((course) => toCatalogCourse(course)),
    offset,
  });
}

async function listCourses(request: Request) {
  const { category, cursor, language, limit } = readQueryParams(request, courseListQuerySchema);
  const offset = cursor ? decodeCursor(cursor) : 0;

  if (offset === null) {
    return errors.badRequest("Invalid pagination cursor");
  }

  const page = await listCoursesPage({ category, language, limit, offset });
  return NextResponse.json(toCoursePageResponse({ offset, page }));
}

export const GET = withApiErrorBoundary("/v1/courses", listCourses);
