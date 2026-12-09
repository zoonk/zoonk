import { createErrorResponse, errors, httpStatus } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { startGoalWork } from "@/lib/goal-content";
import { mergeGoalResponse, readGoalResponse } from "@/lib/goal-response";
import { goalCreateRequestSchema } from "@/lib/openapi/schemas/goals";
import { goalRefusedError, planErrorCodes } from "@/lib/plan-errors";
import { readBody } from "@/lib/request-input";
import { type GoalRefusal } from "@zoonk/core/goals/create-goals";
import {
  listCurrentUserGoalPaths,
  listCurrentUserGoals,
} from "@zoonk/core/goals/list-current-user-goals";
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
  const [list, previous] = await Promise.all([listCurrentUserGoalPaths(), listCurrentUserGoals()]);

  if (!list) {
    return errors.unauthorized();
  }

  const previousGoals = new Map(previous?.goals.map((goal) => [goal.id, goal]));

  return NextResponse.json({
    ...previous,
    ...list,
    goals: list.goals.map((goal) => mergeGoalResponse(goal, previousGoals.get(goal.id))),
  });
}

async function createGoal(request: NextRequest) {
  const {
    dailyMinutes: _day,
    studyDays: _days,
    studyTime: _time,
    goals,
    ...body
  } = await readBody(request, goalCreateRequestSchema);

  const result = await createPathOnboardingGoals({
    ...body,
    goals: goals.map(({ dailyMinutes: _minutes, ...goal }) => goal),
  });

  if (result.status === "unauthorized") {
    return errors.unauthorized();
  }

  if (result.status === "invalidReference") {
    return createErrorResponse({
      code: planErrorCodes.goalReferenceNotFound,
      message: "The exam or course isn't available",
      status: httpStatus.unprocessableEntity,
    });
  }

  if (result.status === "refused") {
    const [first] = result.refused;
    return first ? goalRefusedError(first.decision) : errors.internal();
  }

  const [{ generations, research }, responses] = await Promise.all([
    startGoalWork(result.goals, result.saved),
    Promise.all(result.goals.map(readGoalResponse)),
  ]);

  return NextResponse.json(
    {
      generations,
      goals: responses,
      refused: result.refused.map((refusal) => toRefusalView(refusal)),
      research,
    },
    { status: CREATED },
  );
}

export const GET = withApiErrorBoundary(listGoals);
export const POST = withApiErrorBoundary(createGoal);
