import { accessError } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { withApiImageUrls } from "@/lib/file-urls";
import {
  brandCoursePathParamsSchema,
  brandLanguageQuerySchema,
} from "@/lib/openapi/schemas/brands";
import { readPathParams, readQueryParams } from "@/lib/request-input";
import { getBrandCourse } from "@zoonk/core/brands/directory/get-brand-course";
import { NextResponse } from "next/server";

async function getCourse(
  request: Request,
  context: RouteContext<"/v1/brands/[brandSlug]/courses/by-slug/[courseSlug]">,
) {
  const { language } = readQueryParams(request, brandLanguageQuerySchema);
  const path = await readPathParams(context, brandCoursePathParamsSchema);
  const found = await getBrandCourse({ ...path, language });

  return found?.course
    ? NextResponse.json(withApiImageUrls(found.course))
    : accessError("notFound");
}

export const GET = withApiErrorBoundary(
  "/v1/brands/[brandSlug]/courses/by-slug/[courseSlug]",
  getCourse,
);
