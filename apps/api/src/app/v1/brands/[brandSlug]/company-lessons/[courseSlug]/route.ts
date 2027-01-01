import { accessError } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { toAppSteps } from "@/lib/app-steps";
import { withApiImageUrls } from "@/lib/file-urls";
import {
  brandCoursePathParamsSchema,
  companyLessonQuerySchema,
} from "@/lib/openapi/schemas/brands";
import { readPathParams, readQueryParams } from "@/lib/request-input";
import { withBrandKind } from "@/lib/store-brands";
import { brandSummarySchema } from "@zoonk/core/brands/directory/contract";
import { getBrandProfile } from "@zoonk/core/brands/directory/get-brand-profile";
import { getCompanyLesson } from "@zoonk/core/brands/lessons/get-company-lesson";
import { NextResponse } from "next/server";

async function getLesson(
  request: Request,
  context: RouteContext<"/v1/brands/[brandSlug]/company-lessons/[courseSlug]">,
) {
  const { language, lesson: lessonSlug } = readQueryParams(request, companyLessonQuerySchema);
  const { brandSlug, courseSlug } = await readPathParams(context, brandCoursePathParamsSchema);
  const brand = await getBrandProfile({ brandSlug, language });

  const found = brand?.isClaimed
    ? await getCompanyLesson({
        courseSlug,
        language,
        lessonSlug: lessonSlug ?? null,
        organizationId: brand.id,
      })
    : null;

  if (!brand || !found) {
    return accessError("notFound");
  }

  const { course, lesson, next } = found;
  const steps = await toAppSteps(lesson.steps);

  return NextResponse.json(
    withApiImageUrls({
      brand: withBrandKind(brandSummarySchema.parse(brand)),
      course,
      lesson: { ...lesson, steps },
      next,
    }),
  );
}

export const GET = withApiErrorBoundary(
  "/v1/brands/[brandSlug]/company-lessons/[courseSlug]",
  getLesson,
);
