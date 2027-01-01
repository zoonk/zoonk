import { accessError, createErrorResponse, httpStatus } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { companyConsentNeeded } from "@/lib/company-consent";
import { prepareGoals } from "@/lib/goal-content";
import { brandOpeningPathParamsSchema, openingPlanInputSchema } from "@/lib/openapi/schemas/brands";
import { goalRefusedError } from "@/lib/plan-errors";
import { readBody, readPathParams } from "@/lib/request-input";
import { startOpeningPlan } from "@zoonk/core/brands/openings/start-opening-plan";
import { NextResponse } from "next/server";

async function createOpeningGoal(
  request: Request,
  context: RouteContext<"/v1/brands/[brandSlug]/openings/[openingSlug]/goals">,
) {
  const [input, path] = await Promise.all([
    readBody(request, openingPlanInputSchema),
    readPathParams(context, brandOpeningPathParamsSchema),
  ]);

  const plan = await startOpeningPlan({ ...input, ...path });

  switch (plan.status) {
    case "created":
    case "existing": {
      const { generations } = await prepareGoals([plan.goal]);

      return NextResponse.json(
        { generationId: generations[0]?.generationId ?? null, goalId: plan.goal.id },
        { status: plan.status === "created" ? httpStatus.created : httpStatus.ok },
      );
    }
    case "closed":
      return createErrorResponse({
        code: "OPENING_CLOSED",
        message: "The company closed this job, so nobody new can prepare for it",
        status: httpStatus.conflict,
      });
    case "consentNeeded":
      return companyConsentNeeded(plan.brandSlug);
    case "notFound":
    case "unauthorized":
      return accessError(plan.status);
    case "subscriptionNeeded":
      return createErrorResponse({
        code: "PLUS_REQUIRED",
        message: "The company doesn't pay for this, so preparing takes the person's own Plus",
        status: httpStatus.paymentRequired,
      });
    case "limitReached":
    case "signUpRequired":
    case "slowDown":
      return goalRefusedError(plan);
    default:
      return plan satisfies never;
  }
}

export const POST = withApiErrorBoundary(
  "/v1/brands/[brandSlug]/openings/[openingSlug]/goals",
  createOpeningGoal,
);
