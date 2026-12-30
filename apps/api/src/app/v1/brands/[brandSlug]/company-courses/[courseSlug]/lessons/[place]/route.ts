import { accessError } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { toAppSteps } from "@/lib/app-steps";
import { withApiImageUrls } from "@/lib/file-urls";
import {
  brandLanguageQuerySchema,
  companyLessonPathParamsSchema,
} from "@/lib/openapi/schemas/brands";
import { readPathParams, readQueryParams } from "@/lib/request-input";
import { withBrandKind } from "@/lib/store-brands";
import { getCompanyLesson } from "@zoonk/core/brands/lessons/get-company-lesson";
import { NextResponse } from "next/server";

async function getLesson(
  request: Request,
  context: RouteContext<"/v1/brands/[brandSlug]/company-courses/[courseSlug]/lessons/[place]">,
) {
  const { language } = readQueryParams(request, brandLanguageQuerySchema);
  const path = await readPathParams(context, companyLessonPathParamsSchema);
  const found = await getCompanyLesson({ ...path, language });

  if (!found) {
    return accessError("notFound");
  }

  const { brand, course, lesson, next, place } = found;
  const steps = await toAppSteps(lesson.steps);

  return NextResponse.json(
    withApiImageUrls({
      brand: withBrandKind(brand),
      course,
      lesson: { ...lesson, steps },
      next,
      place,
    }),
  );
}

export const GET = withApiErrorBoundary(
  "/v1/brands/[brandSlug]/company-courses/[courseSlug]/lessons/[place]",
  getLesson,
);
