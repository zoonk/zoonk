import { accessError, createErrorResponse, errors, httpStatus } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { prepareBrandPlan } from "@/lib/brand-requests";
import { brandRequestPathParamsSchema } from "@/lib/openapi/schemas/paths";
import { goalRefusedError } from "@/lib/plan-errors";
import { readPathParams } from "@/lib/request-input";
import { startBrandPlan } from "@zoonk/core/brands/problems/start-brand-plan";
import { type NextRequest, NextResponse } from "next/server";

const CREATED = 201;

async function createBrandRequestGoal(
  _request: NextRequest,
  context: RouteContext<"/v1/brand-requests/[requestId]/goals">,
) {
  const { requestId } = await readPathParams(context, brandRequestPathParamsSchema);
  const plan = await startBrandPlan({ requestId });

  switch (plan.status) {
    case "created":
      return NextResponse.json(await prepareBrandPlan({ plan, requestId }), { status: CREATED });
    case "existing":
      return NextResponse.json(await prepareBrandPlan({ plan, requestId }), {
        status: httpStatus.ok,
      });
    case "consentNeeded":
      return createErrorResponse({
        code: "CONSENT_NEEDED",
        details: { brandSlug: plan.brandSlug },
        message: "The person hasn't accepted what this company sees about them",
        status: httpStatus.conflict,
      });
    case "nothingToPlan":
      return errors.unprocessableEntity("The company can't help with this request");
    case "notFound":
    case "unauthorized":
      return accessError(plan.status);
    case "limitReached":
    case "signUpRequired":
    case "slowDown":
      return goalRefusedError(plan);
    default:
      return plan satisfies never;
  }
}

export const POST = withApiErrorBoundary(
  "/v1/brand-requests/[requestId]/goals",
  createBrandRequestGoal,
);
