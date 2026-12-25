import { getFreePlanLimits } from "@zoonk/core/entitlements/plan-limits";
import {
  pathGoalCreateInputSchema,
  pathGoalUpdateInputSchema,
} from "@zoonk/core/goals/goal-path-contract";
import { z } from "zod";
import {
  goalCreateResponseSchema,
  goalListResponseSchema,
  goalUpdateResponseSchema,
} from "../schemas/goals";
import { goalPathParamsSchema } from "../schemas/paths";
import { goalUpdateInvalidResponse, planChangedWhileSavingResponse } from "../schemas/plan-errors";
import {
  authenticatedErrors,
  authenticatedResourceErrors,
  errorResponse,
  guestRefusalResponse,
  jsonBody,
  jsonResponse,
  tooManyRequestsResponse,
  unauthorizedResponse,
} from "../schemas/responses";

const goalUpdateRequestSchema = z
  .strictObject(pathGoalUpdateInputSchema.shape)
  .meta({ id: "GoalUpdateInput", override: { minProperties: 1 } });

export const goalPaths = {
  "/goals": {
    get: {
      description:
        "The learner's goals that aren't archived: the main goal first (the one the tabs show), then the rest oldest first.",
      operationId: "listGoals",
      responses: {
        "200": jsonResponse(goalListResponseSchema, "The learner's goals"),
        "401": unauthorizedResponse,
      },
      summary: "List goals",
    },
    post: {
      description: `Creates one goal, or several at once (the first is the main goal), each with an empty plan the planner fills. Each goal counts against the learner's plan (free accounts follow up to ${getFreePlanLimits().activeGoals} active goals at once; guests start one); goals the plan allows are created even when a later one isn't, and 429 means none was (403 \`SIGN_UP_REQUIRED\` for a guest once the day's AI budget all guests share is spent). \`pauseGoalId\` makes room by pausing one of the learner's active goals in the same write, so a refused start pauses nothing. The first new goal becomes the one the tabs show. Each goal's research and plan start after the response, and \`firstLesson\` says whether its first lesson can be played meanwhile. A goal from the learner's onboarding card (\`details.onboardingId\`) holds its place on that card (its index among the goals sent, or \`details.onboardingPlace\` for one started later from the card): sending the same card again, after a lost response or from another window, returns the goal already started there, charges nothing and creates nothing, until the learner archives that goal.`,
      operationId: "createGoals",
      requestBody: jsonBody(pathGoalCreateInputSchema),
      responses: {
        "201": jsonResponse(goalCreateResponseSchema, "The goals created and the ones refused"),
        ...authenticatedErrors,
        "403": guestRefusalResponse,
        "422": errorResponse(
          "GOAL_REFERENCE_NOT_FOUND when an exam or course isn't available, or `details.onboardingId` names no card of the learner's (one a changed answer replaced included), before anything is charged or written; TARGET_DATE_OUT_OF_RANGE when a new explicit date is before tomorrow or after calendar day 3,650 from the learner's today (a goal from an onboarding card starts without such a date instead). A range refusal writes no goal or plan; details give the nearest accepted date.",
        ),
        "429": tooManyRequestsResponse,
      },
      summary: "Create goals",
    },
  },
  "/goals/{goalId}": {
    patch: {
      description:
        "Updates a goal’s name, status or settings. TargetDate applies to exam goals. Resuming counts against the account’s active-goal limit. Archiving the current goal switches to another active goal when available.",
      operationId: "updateGoal",
      requestBody: jsonBody(goalUpdateRequestSchema),
      requestParams: { path: goalPathParamsSchema },
      responses: {
        ...authenticatedResourceErrors,
        "200": jsonResponse(
          goalUpdateResponseSchema,
          "The goal and the plan change it made, if any",
        ),
        "409": planChangedWhileSavingResponse,
        "422": goalUpdateInvalidResponse,
        "429": tooManyRequestsResponse,
      },
      summary: "Update a goal",
    },
  },
};
