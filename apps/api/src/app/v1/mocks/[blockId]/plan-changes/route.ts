import { errors } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { mockPathParamsSchema } from "@/lib/openapi/schemas/paths";
import { readBody, readPathParams } from "@/lib/request-input";
import { adaptPlanFromMock } from "@zoonk/core/exams/mocks/adapt-plan-from-mock";
import { mockPlanOfferInputSchema } from "@zoonk/core/exams/mocks/mock-contract";
import { type NextRequest, NextResponse } from "next/server";

async function postPlanChange(
  request: NextRequest,
  context: RouteContext<"/v1/mocks/[blockId]/plan-changes">,
) {
  const [body, path] = await Promise.all([
    readBody(request, mockPlanOfferInputSchema),
    readPathParams(context, mockPathParamsSchema),
  ]);

  const result = await adaptPlanFromMock({ blockId: path.blockId, input: body });

  if (result.status === "applied") {
    return NextResponse.json(result);
  }

  if (result.status === "unchanged") {
    return NextResponse.json({ changeId: null, lessonsSkipped: 0, status: "unchanged" });
  }

  return result.status === "unauthorized" ? errors.unauthorized() : errors.notFound();
}

export const POST = withApiErrorBoundary("/v1/mocks/[blockId]/plan-changes", postPlanChange);
