import { type GoalNextResult } from "@zoonk/core/stops/goal-next-contract";
import { createErrorResponse, httpStatus } from "./api-errors";
import { studySessionError } from "./study-session-errors";
import { todayErrorCodes } from "./today-errors";

export function goalNextUnavailableError(result: Exclude<GoalNextResult, { status: "ready" }>) {
  return result.status === "planNotReady"
    ? createErrorResponse({
        code: todayErrorCodes.planNotReady,
        message: "Your plan is still being built",
        status: httpStatus.conflict,
      })
    : studySessionError({ status: result.status });
}
