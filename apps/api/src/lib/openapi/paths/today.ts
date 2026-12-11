import { todayStudySessionInputSchema } from "@zoonk/core/sessions/contract";
import { studySessionErrorCodes } from "../../study-session-errors";
import { todayErrorCodes } from "../../today-errors";
import {
  conflictResponse,
  notFoundResponse,
  unauthorizedResponse,
  validationErrorResponse,
} from "../schemas/responses";
import { todayResponseSchema } from "../schemas/today";
import { AUTHENTICATED_SECURITY } from "../security";

export const todayPaths = {
  "/today": {
    get: {
      description:
        "The open set or next work, the goal's missions, the learner-local week and at most one insight. The active goal is used when no goal is specified. The read uses `timeZone` when supplied and makes no changes.",
      operationId: "getToday",
      requestParams: { query: todayStudySessionInputSchema },
      responses: {
        "200": {
          content: { "application/json": { schema: todayResponseSchema } },
          description: "Today",
        },
        "400": validationErrorResponse,
        "401": unauthorizedResponse,
        "404": {
          ...notFoundResponse,
          description: `The goal doesn't exist, or the learner has no active goal yet (only quick explanations count as none: they have no day to plan). Error code without a goal: ${todayErrorCodes.noGoal}.`,
        },
        "409": {
          ...conflictResponse,
          description: `The goal is paused, completed or archived (${studySessionErrorCodes.goalNotActive}), or its plan isn't ready (${todayErrorCodes.planNotReady}, with the goal in \`details\`): either the goal's onboarding isn't over (questions are left, since a plan built before they're answered isn't the learner's yet, or its plan reveal isn't seen yet: \`planRevealed\` false on \`GET /goals/{goalId}/onboarding\`), or the plan is still being built and a later request gets it.`,
        },
      },
      security: AUTHENTICATED_SECURITY,
      summary: "Get Today",
      tags: ["Study sessions"],
    },
  },
};
