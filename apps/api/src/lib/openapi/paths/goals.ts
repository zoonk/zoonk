import { getFreePlanLimits } from "@zoonk/core/entitlements/plan-limits";
import { pathGoalUpdateInputSchema } from "@zoonk/core/goals/goal-path-contract";
import { z } from "zod";
import {
  goalCreateRequestSchema,
  goalCreateResponseSchema,
  goalListResponseSchema,
  goalResponseSchema,
  goalUpdateResponseSchema,
} from "../schemas/goals";
import { goalPathParamsSchema } from "../schemas/paths";
import { goalUpdateInvalidResponse, planChangedWhileSavingResponse } from "../schemas/plan-errors";
import {
  guestRefusalResponse,
  notFoundResponse,
  tooManyRequestsResponse,
  unauthorizedResponse,
  unprocessableEntityResponse,
  validationErrorResponse,
} from "../schemas/responses";
import { AUTHENTICATED_SECURITY } from "../security";

const goalErrors = {
  "400": validationErrorResponse,
  "401": unauthorizedResponse,
  "404": notFoundResponse,
} as const;

const goalUpdateRequestSchema = z
  .strictObject(pathGoalUpdateInputSchema.shape)
  .meta({ id: "GoalUpdateInput", override: { minProperties: 1 } });

export const goalPaths = {
  "/goals": {
    get: {
      description:
        "The learner's goals that aren't archived: the main goal first (the one the tabs show, whose session comes first), with the day's total minutes across active goals.",
      operationId: "listGoals",
      responses: {
        "200": {
          content: { "application/json": { schema: goalListResponseSchema } },
          description: "The learner's goals",
        },
        "401": unauthorizedResponse,
      },
      security: AUTHENTICATED_SECURITY,
      summary: "List goals",
      tags: ["Goals"],
    },
    post: {
      description: `Creates one goal, or several that share the day's minutes (the first is the main goal and gets twice each other's share), each with an empty plan the planner fills. Each goal counts against the learner's plan (free accounts follow up to ${getFreePlanLimits().activeGoals} active goals at once; guests start one); goals the plan allows are created even when a later one isn't, and 429 means none was (403 \`SIGN_UP_REQUIRED\` for a guest once the day's AI budget all guests share is spent). \`pauseGoalId\` makes room by pausing one of the learner's active goals in the same write, so a refused start pauses nothing. The first new goal becomes the one the tabs show. Research starts for exam and learn goals. A goal from the learner's onboarding card (\`details.onboardingId\`) holds its place on that card (its index among the goals sent, or \`details.onboardingPlace\` for one started later from the card): sending the same card again, after a lost response or from another window, returns the goal already started there with its run, charges nothing and creates nothing, until the learner archives that goal.`,
      operationId: "createGoals",
      requestBody: {
        content: { "application/json": { schema: goalCreateRequestSchema } },
        required: true,
      },
      responses: {
        "201": {
          content: { "application/json": { schema: goalCreateResponseSchema } },
          description: "The goals created, the ones refused and the research started",
        },
        "400": validationErrorResponse,
        "401": unauthorizedResponse,
        "403": guestRefusalResponse,
        "422": {
          ...unprocessableEntityResponse,
          description:
            "GOAL_REFERENCE_NOT_FOUND when an exam or course isn't available; TARGET_DATE_OUT_OF_RANGE when a new explicit date is before tomorrow or after calendar day 3,650 from the learner's today (a goal from an onboarding card starts without such a date instead). A range refusal writes no goal or plan; details give the nearest accepted date.",
        },
        "429": tooManyRequestsResponse,
      },
      security: AUTHENTICATED_SECURITY,
      summary: "Create goals",
      tags: ["Goals"],
    },
  },
  "/goals/{goalId}": {
    get: {
      description: "One of the learner's goals with a short summary of its plan.",
      operationId: "getGoal",
      requestParams: { path: goalPathParamsSchema },
      responses: {
        ...goalErrors,
        "200": {
          content: { "application/json": { schema: goalResponseSchema } },
          description: "The goal",
        },
      },
      security: AUTHENTICATED_SECURITY,
      summary: "Get a goal",
      tags: ["Goals"],
    },
    patch: {
      description:
        "Updates a goal’s name, status or settings. TargetDate applies to exam goals. Resuming counts against the account’s active-goal limit. Archiving the current goal switches to another active goal when available.",
      operationId: "updateGoal",
      requestBody: {
        content: { "application/json": { schema: goalUpdateRequestSchema } },
        required: true,
      },
      requestParams: { path: goalPathParamsSchema },
      responses: {
        ...goalErrors,
        "200": {
          content: { "application/json": { schema: goalUpdateResponseSchema } },
          description: "The goal and the plan change it made, if any",
        },
        "409": planChangedWhileSavingResponse,
        "422": goalUpdateInvalidResponse,
        "429": tooManyRequestsResponse,
      },
      security: AUTHENTICATED_SECURITY,
      summary: "Update a goal",
      tags: ["Goals"],
    },
  },
};
