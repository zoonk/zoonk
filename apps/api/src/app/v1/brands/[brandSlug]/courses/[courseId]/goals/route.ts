import { accessError, httpStatus } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { companyConsentNeeded } from "@/lib/brand-requests";
import { prepareGoals } from "@/lib/goal-content";
import {
  academyCoursePathParamsSchema,
  academyCoursePlanInputSchema,
} from "@/lib/openapi/schemas/brands";
import { goalRefusedError } from "@/lib/plan-errors";
import { readBody, readPathParams } from "@/lib/request-input";
import { startAcademyCourse } from "@zoonk/core/brands/problems/start-academy-course";
import { NextResponse } from "next/server";

async function createBrandCourseGoal(
  request: Request,
  context: RouteContext<"/v1/brands/[brandSlug]/courses/[courseId]/goals">,
) {
  const [input, path] = await Promise.all([
    readBody(request, academyCoursePlanInputSchema),
    readPathParams(context, academyCoursePathParamsSchema),
  ]);

  const plan = await startAcademyCourse({ ...input, ...path });

  switch (plan.status) {
    case "created":
    case "existing": {
      const { generations } = await prepareGoals([plan.goal]);

      return NextResponse.json(
        { generationId: generations[0]?.generationId ?? null, goalId: plan.goal.id },
        { status: plan.status === "created" ? httpStatus.created : httpStatus.ok },
      );
    }
    case "consentNeeded":
      return companyConsentNeeded(plan.brandSlug);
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
  "/v1/brands/[brandSlug]/courses/[courseId]/goals",
  createBrandCourseGoal,
);
