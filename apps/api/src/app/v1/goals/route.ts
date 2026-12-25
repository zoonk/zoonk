import { createErrorResponse, errors, httpStatus } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { prepareGoals } from "@/lib/goal-content";
import { goalRefusedError, planErrorCodes } from "@/lib/plan-errors";
import { readBody } from "@/lib/request-input";
import { type GoalRefusal } from "@zoonk/core/goals/create-goals";
import { pathGoalCreateInputSchema } from "@zoonk/core/goals/goal-path-contract";
import { listCurrentUserGoalPaths } from "@zoonk/core/goals/list-current-user-goals";
import { createPathOnboardingGoals } from "@zoonk/core/view-models/onboarding/create-onboarding-goals";
import { type NextRequest, NextResponse } from "next/server";

const CREATED = 201;

function toRefusalView(refusal: GoalRefusal) {
  const { decision, index } = refusal;

  return {
    index,
    limit: decision.status === "limitReached" ? decision.limit : null,
    retryAfterSeconds: decision.status === "slowDown" ? decision.retryAfterSeconds : null,
  };
}

async function listGoals() {
  const list = await listCurrentUserGoalPaths();

  if (!list) {
    return errors.unauthorized();
  }

  return NextResponse.json(list);
}

async function createGoal(request: NextRequest) {
  const body = await readBody(request, pathGoalCreateInputSchema);
  const result = await createPathOnboardingGoals(body);

  if (result.status === "unauthorized") {
    return errors.unauthorized();
  }

  if (result.status === "invalidReference") {
    return createErrorResponse({
      code: planErrorCodes.goalReferenceNotFound,
      message: "The exam, course or onboarding card isn't available",
      status: httpStatus.unprocessableEntity,
    });
  }

  if (result.status === "refused") {
    const [first] = result.refused;
    return first ? goalRefusedError(first.decision) : errors.internal();
  }

  // A plan's run is already owed by creating its goal.
  const { generations } = await prepareGoals(
    result.goals.filter((goal) => goal.kind === "explain"),
  );

  return NextResponse.json(
    {
      firstLesson: result.firstLesson,
      generations,
      goals: result.goals,
      onboardingMissions: result.onboardingMissions,
      refused: result.refused.map((refusal) => toRefusalView(refusal)),
    },
    { status: CREATED },
  );
}

export const GET = withApiErrorBoundary("/v1/goals", listGoals);
export const POST = withApiErrorBoundary("/v1/goals", createGoal);
