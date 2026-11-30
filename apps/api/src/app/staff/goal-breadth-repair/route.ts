import { createErrorResponse, errors, httpStatus } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { readBody } from "@/lib/request-input";
import { GOAL_BREADTHS } from "@zoonk/core/goals/goal-breadth";
import { repairGoalBreadth } from "@zoonk/core/staff/repair-goal-breadth";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { NextResponse } from "next/server";
import { z } from "zod";

const inputSchema = z.strictObject({
  apply: z.boolean().default(false),
  breadth: z.enum(GOAL_BREADTHS),
  goalId: uuidSchema(),
});

async function repairBreadth(request: Request) {
  const input = await readBody(request, inputSchema);
  const result = await repairGoalBreadth(input);

  if (result.status === "unauthorized") {
    return errors.unauthorized();
  }

  if (result.status === "missingScope" && input.apply) {
    return createErrorResponse({
      code: "REPAIR_SCOPE_REQUIRED",
      message: "Log in with pnpm zoonk login --repair to apply repairs.",
      status: httpStatus.forbidden,
    });
  }

  if (result.status === "missingScope" || result.status === "forbidden") {
    return errors.forbidden();
  }

  if (result.status === "notFound") {
    return errors.notFound("No active learn goal with this id outside a course start");
  }

  return NextResponse.json(result);
}

export const POST = withApiErrorBoundary(repairBreadth);
