import { accessError, errors, httpStatus } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { companyConsentNeeded, prepareBrandPlan } from "@/lib/brand-requests";
import { brandRequestPathParamsSchema } from "@/lib/openapi/schemas/paths";
import { goalRefusedError } from "@/lib/plan-errors";
import { readBody, readPathParams } from "@/lib/request-input";
import { brandPlanInputSchema } from "@zoonk/core/brands/problems/brand-request-contract";
import { startBrandPlan } from "@zoonk/core/brands/problems/start-brand-plan";
import { type NextRequest, NextResponse } from "next/server";

async function createBrandRequestGoal(
  request: NextRequest,
  context: RouteContext<"/v1/brand-requests/[requestId]/goals">,
) {
  const [{ agreed }, { requestId }] = await Promise.all([
    readBody(request, brandPlanInputSchema, { emptyBody: {} }),
    readPathParams(context, brandRequestPathParamsSchema),
  ]);

  const plan = await startBrandPlan({ agreed, requestId });

  switch (plan.status) {
    case "created":
      return NextResponse.json(await prepareBrandPlan({ plan, requestId }), {
        status: httpStatus.created,
      });
    case "existing":
      return NextResponse.json(await prepareBrandPlan({ plan, requestId }), {
        status: httpStatus.ok,
      });
    case "consentNeeded":
      return companyConsentNeeded(plan.brandSlug);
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
