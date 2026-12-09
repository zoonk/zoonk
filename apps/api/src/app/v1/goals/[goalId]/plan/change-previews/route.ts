import { accessError } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { goalPathParamsSchema } from "@/lib/openapi/schemas/paths";
import { planChangeInvalid } from "@/lib/plan-errors";
import { serializePathEffect } from "@/lib/plan-path-response";
import { readBody, readPathParams } from "@/lib/request-input";
import { pathChangeInputSchema } from "@zoonk/core/plans/path-plan-contract";
import { previewPathChange } from "@zoonk/core/plans/preview-plan-change";
import { type NextRequest, NextResponse } from "next/server";

async function createPreview(
  request: NextRequest,
  context: RouteContext<"/v1/goals/[goalId]/plan/change-previews">,
) {
  const [body, path] = await Promise.all([
    readBody(request, pathChangeInputSchema),
    readPathParams(context, goalPathParamsSchema),
  ]);

  const result = await previewPathChange({ goalId: path.goalId, input: body });

  if (result.status === "invalid") {
    return planChangeInvalid(result);
  }

  return result.status === "ready"
    ? NextResponse.json({
        ...result.preview,
        effect: serializePathEffect(result.preview.effect),
        feasibility: null,
        finishDate: null,
      })
    : accessError(result.status);
}

export const POST = withApiErrorBoundary(createPreview);
