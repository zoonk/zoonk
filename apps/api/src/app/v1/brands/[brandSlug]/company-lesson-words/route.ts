import { accessError } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { brandLanguageQuerySchema } from "@/lib/openapi/schemas/brands";
import { brandPathParamsSchema } from "@/lib/openapi/schemas/paths";
import { readPathParams, readQueryParams } from "@/lib/request-input";
import { getBrandProfile } from "@zoonk/core/brands/directory/get-brand-profile";
import { listLessonWords } from "@zoonk/core/brands/lessons/list-lesson-words";
import { NextResponse } from "next/server";

async function getWords(
  request: Request,
  context: RouteContext<"/v1/brands/[brandSlug]/company-lesson-words">,
) {
  const { language } = readQueryParams(request, brandLanguageQuerySchema);
  const { brandSlug } = await readPathParams(context, brandPathParamsSchema);
  const brand = await getBrandProfile({ brandSlug, language });

  return brand?.isClaimed
    ? NextResponse.json({ lessons: await listLessonWords({ language, organizationId: brand.id }) })
    : accessError("notFound");
}

export const GET = withApiErrorBoundary("/v1/brands/[brandSlug]/company-lesson-words", getWords);
