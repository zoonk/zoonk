import { type GoalTodayResult } from "@zoonk/core/view-models/today/get-today";
import { createErrorResponse, httpStatus } from "./api-errors";
import { studySessionError } from "./study-session-errors";

export const todayErrorCodes = {
  /** A learner with no active goal has no Today yet: native apps open onboarding on this code. */
  noGoal: "NO_ACTIVE_GOAL",
  planNotReady: "PLAN_NOT_READY",
} as const;

function noGoalError() {
  return createErrorResponse({
    code: todayErrorCodes.noGoal,
    message: "Start a goal to plan your days",
    status: httpStatus.notFound,
  });
}

function planNotReadyError(goal: Extract<GoalTodayResult, { status: "preparing" }>["goal"]) {
  return createErrorResponse({
    code: todayErrorCodes.planNotReady,
    details: { goal },
    message: "Your plan is still being built",
    status: httpStatus.conflict,
  });
}

export function todayUnavailableError(result: Exclude<GoalTodayResult, { status: "ready" }>) {
  if (result.status === "noGoal") {
    return noGoalError();
  }

  if (result.status === "preparing") {
    return planNotReadyError(result.goal);
  }

  return studySessionError(result);
}
