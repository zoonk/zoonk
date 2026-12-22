import { accessError, createErrorResponse, httpStatus } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { answerAhead, readBrandRequest } from "@/lib/brand-requests";
import { usageDecisionError } from "@/lib/lesson-player-errors";
import { brandPathParamsSchema } from "@/lib/openapi/schemas/paths";
import { readBody, readPathParams } from "@/lib/request-input";
import { brandRequestInputSchema } from "@zoonk/core/brands/problems/brand-request-contract";
import { startBrandRequest } from "@zoonk/core/brands/problems/start-brand-request";
import { type NextRequest, NextResponse } from "next/server";

const CREATED = 201;

async function createBrandRequest(
  request: NextRequest,
  context: RouteContext<"/v1/brands/[brandSlug]/requests">,
) {
  const [input, path] = await Promise.all([
    readBody(request, brandRequestInputSchema),
    readPathParams(context, brandPathParamsSchema),
  ]);

  const result = await startBrandRequest({ brandSlug: path.brandSlug, input });

  switch (result.status) {
    case "read":
      await answerAhead(result.request);
      return NextResponse.json(result.request, { status: CREATED });
    case "reading":
      return NextResponse.json(await readBrandRequest(result.request), {
        status: httpStatus.accepted,
      });
    case "notFound":
    case "unauthorized":
      return accessError(result.status);
    case "materialUnavailable":
      return createErrorResponse({
        code: "MATERIAL_UNAVAILABLE",
        details: { sourceIds: result.sourceIds },
        message: "Material in sourceIds names none of the learner's uploads",
        status: httpStatus.unprocessableEntity,
      });
    case "limitReached":
    case "signUpRequired":
    case "slowDown":
      return usageDecisionError(result);
    default:
      return result satisfies never;
  }
}

export const POST = withApiErrorBoundary("/v1/brands/[brandSlug]/requests", createBrandRequest);
