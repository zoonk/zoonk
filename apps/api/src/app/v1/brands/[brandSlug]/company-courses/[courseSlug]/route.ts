import { accessError } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { withApiImageUrls } from "@/lib/file-urls";
import {
  brandCoursePathParamsSchema,
  brandLanguageQuerySchema,
} from "@/lib/openapi/schemas/brands";
import { readPathParams, readQueryParams } from "@/lib/request-input";
import { withBrandKind } from "@/lib/store-brands";
import { brandSummarySchema } from "@zoonk/core/brands/directory/contract";
import { getBrandProfile } from "@zoonk/core/brands/directory/get-brand-profile";
import { findCompanyCourse } from "@zoonk/core/brands/lessons/company-courses";
import { NextResponse } from "next/server";

async function getCourse(
  request: Request,
  context: RouteContext<"/v1/brands/[brandSlug]/company-courses/[courseSlug]">,
) {
  const { language } = readQueryParams(request, brandLanguageQuerySchema);
  const { brandSlug, courseSlug } = await readPathParams(context, brandCoursePathParamsSchema);
  const brand = await getBrandProfile({ brandSlug, language });

  const found = brand?.isClaimed
    ? await findCompanyCourse({ language, organizationId: brand.id, slug: courseSlug })
    : null;

  return brand && found
    ? NextResponse.json(
        withApiImageUrls({
          brand: withBrandKind(brandSummarySchema.parse(brand)),
          course: found.course,
        }),
      )
    : accessError("notFound");
}

export const GET = withApiErrorBoundary(
  "/v1/brands/[brandSlug]/company-courses/[courseSlug]",
  getCourse,
);
