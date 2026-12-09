import { suggestedGoalAnswerSchema } from "@zoonk/core/goals/suggestions/suggested-goal-contract";
import {
  acknowledgeTodayPlanChangeInputSchema,
  acknowledgedTodayPlanChangeSchema,
} from "@zoonk/core/plans/today-change-contract";
import { todayStudySessionInputSchema } from "@zoonk/core/sessions/contract";
import { studyClientFeaturesParams } from "../../study-client-features";
import { studySessionErrorCodes } from "../../study-session-errors";
import { todayErrorCodes } from "../../today-errors";
import { suggestedGoalPathParamsSchema } from "../schemas/paths";
import {
  conflictResponse,
  notFoundResponse,
  unauthorizedResponse,
  validationErrorResponse,
} from "../schemas/responses";
import { suggestedGoalResultSchema } from "../schemas/suggested-goals";
import { todayOperationResponseSchema } from "../schemas/today";
import { AUTHENTICATED_SECURITY } from "../security";

export const todayPaths = {
  "/me/suggested-goals/{suggestionId}": {
    patch: {
      description:
        "Accepts or dismisses a suggested goal from Today. Accepting only records the answer: open onboarding with the suggestion's title as the goal. Either answer closes it, and the next one (if any) shows on Today.",
      operationId: "answerSuggestedGoal",
      requestBody: {
        content: { "application/json": { schema: suggestedGoalAnswerSchema } },
        required: true,
      },
      requestParams: { path: suggestedGoalPathParamsSchema },
      responses: {
        "200": {
          content: { "application/json": { schema: suggestedGoalResultSchema } },
          description: "The answered suggested goal",
        },
        "400": validationErrorResponse,
        "401": unauthorizedResponse,
        "404": notFoundResponse,
        "409": {
          ...conflictResponse,
          description: `The suggested goal was already answered. Error code: ${todayErrorCodes.suggestedGoalAlreadyAnswered}.`,
        },
      },
      security: AUTHENTICATED_SECURITY,
      summary: "Answer a suggested goal",
      tags: ["Study sessions"],
    },
  },
  "/today": {
    get: {
      description:
        "The open set or next work, the goal's missions, the learner-local week and at most one insight. The active goal is used when no goal is specified. The read uses `timeZone` when supplied and makes no changes.",
      operationId: "getToday",
      requestParams: { query: todayStudySessionInputSchema, ...studyClientFeaturesParams },
      responses: {
        "200": {
          content: { "application/json": { schema: todayOperationResponseSchema } },
          description: "Today",
        },
        "400": validationErrorResponse,
        "401": unauthorizedResponse,
        "404": {
          ...notFoundResponse,
          description: `The goal doesn't exist, or the learner has no active goal yet (only quick explanations count as none: they have no day to plan). Error code without a goal: ${todayErrorCodes.noGoal}, with \`details.suggestedGoal\` (a SuggestedGoal or null) to offer before opening onboarding.`,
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
  "/today/plan-change/acknowledgments": {
    post: {
      description:
        "Acknowledges a saved mandatory notice by its UUID without opening a session. Replays acknowledge the same notice. Read Today again if the notice is no longer available.",
      operationId: "acknowledgeTodayPlanChange",
      requestBody: {
        content: { "application/json": { schema: acknowledgeTodayPlanChangeInputSchema } },
        required: true,
      },
      responses: {
        "200": {
          content: { "application/json": { schema: acknowledgedTodayPlanChangeSchema } },
          description: "The stored notice ID",
        },
        "400": validationErrorResponse,
        "401": unauthorizedResponse,
        "404": notFoundResponse,
        "409": {
          ...conflictResponse,
          description: `The goal is inactive, or the shown day or plan inputs changed (${todayErrorCodes.planChangeReadChanged}). Read Today again.`,
        },
      },
      security: AUTHENTICATED_SECURITY,
      summary: "Acknowledge Today's plan change",
      tags: ["Study sessions"],
    },
  },
};
