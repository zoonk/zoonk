import { ownLevelChangeInputSchema } from "@zoonk/core/plans/own-level-contract";
import { planChangeSchema } from "@zoonk/core/plans/plan-change-contract";
import { planChangeInputSchema } from "@zoonk/core/plans/plan-contract";
import { planChangeDecisionInputSchema } from "@zoonk/core/plans/plan-decision-contract";
import { planLinkStartInputSchema } from "@zoonk/core/plans/plan-link-contract";
import { planToolChoiceInputSchema } from "@zoonk/core/plans/plan-tool-choice-contract";
import { contentWritingResponse } from "../schemas/content-writing";
import { goalResponseSchema } from "../schemas/goals";
import {
  goalPathParamsSchema,
  planChangePathParamsSchema,
  planLinkPathParamsSchema,
} from "../schemas/paths";
import { ownLevelChangeSchema, planChangeResultSchema } from "../schemas/plan-change-results";
import {
  planChangeInvalidResponse,
  planChangedWhileSavingResponse,
  planDateChangeInvalidResponse,
} from "../schemas/plan-errors";
import { planLinkResponseSchema, planResponseSchema } from "../schemas/plans";
import {
  conflictResponse,
  guestRefusalResponse,
  notFoundResponse,
  tooManyRequestsResponse,
  unauthorizedResponse,
  unprocessableEntityResponse,
  validationErrorResponse,
} from "../schemas/responses";
import { AUTHENTICATED_SECURITY, OPTIONAL_AUTHENTICATION_SECURITY } from "../security";

const planErrors = {
  "400": validationErrorResponse,
  "401": unauthorizedResponse,
  "404": notFoundResponse,
} as const;

export const planPaths = {
  "/goals/{goalId}/plan": {
    get: {
      description:
        "The plan at every zoom level: each phase with the current one chapter by chapter, this week day by day, the status (the learner's pace against the plan: keeping pace, ahead, a bit behind with the fix, or needs adjusting), the estimate and its pace, what the learner's own time covers (the time that covers everything is asked for with `POST /goals/{goalId}/plan/time-to-cover`), the areas to focus on or skip, and recent changes with proposals waiting for an OK. Free exam plans mark mocks and days past the first week as Plus.",
      operationId: "getGoalPlan",
      requestParams: { path: goalPathParamsSchema },
      responses: {
        ...planErrors,
        "200": {
          content: { "application/json": { schema: planResponseSchema } },
          description: "The plan",
        },
      },
      security: AUTHENTICATED_SECURITY,
      summary: "Get a goal's plan",
      tags: ["Plans"],
    },
  },
  "/goals/{goalId}/plan/changes": {
    post: {
      description:
        "Applies a change the learner made in the plan: daily time, a weekday's time or a rest day, a light week, the date, areas to focus on (more time and depth, starting right away), skip or bring back, areas to start past their basics, optional exam strategy, or steering. It re-plans from today and can be undone, and the server prepares the lessons it brings in soon. A change that wouldn't do what it asks isn't saved and answers `unchanged` with the reason: exam strategy the plan already holds (`setExtras`), focusing on subjects that would move nothing, or more or less of some subjects (`focusAreas`, `reduceAreas`) that would do the opposite in the plan the learner sees.",
      operationId: "createPlanChange",
      requestBody: {
        content: { "application/json": { schema: planChangeInputSchema } },
        required: true,
      },
      requestParams: { path: goalPathParamsSchema },
      responses: {
        ...planErrors,
        "200": {
          content: { "application/json": { schema: planChangeResultSchema } },
          description: "The applied change",
        },
        "409": planChangedWhileSavingResponse,
        "422": planDateChangeInvalidResponse,
      },
      security: AUTHENTICATED_SECURITY,
      summary: "Change a plan",
      tags: ["Plans"],
    },
  },
  "/goals/{goalId}/plan/changes/{changeId}": {
    post: {
      description:
        "The learner's answer to a change: applied or declined for a proposal, undone for the latest applied edit or a test-out (while the plan is still as it left it), or seen for an applied change the learner has acknowledged. Applying a proposal sends the `quote` the learner saw and works the change out against the plan as it is today first: when that differs from the `effect` it had, or `quote` isn't the change's current one (another app or a retried request already got today's numbers), nothing is applied and the answer is the change still `proposed`, with today's `effect` and `quote`, for the learner to answer again. Applying or undoing a change prepares the lessons it brings in soon on the server; ask for nothing after it. 409 when the change was already answered or the plan moved on.",
      operationId: "decidePlanChange",
      requestBody: {
        content: { "application/json": { schema: planChangeDecisionInputSchema } },
        required: true,
      },
      requestParams: { path: planChangePathParamsSchema },
      responses: {
        ...planErrors,
        "200": {
          content: { "application/json": { schema: planChangeSchema } },
          description: "The change",
        },
        "409": conflictResponse,
        "422": planChangeInvalidResponse,
      },
      security: AUTHENTICATED_SECURITY,
      summary: "Answer or undo a plan change",
      tags: ["Plans"],
    },
  },
  "/goals/{goalId}/plan/own-level": {
    post: {
      description:
        "Changes the learner's own level (nothing yet, basic, intermediate or advanced) from the plan. Past work is never undone: known skills and passed test-outs stay. A lower level adds the foundations the plan left out, right before the skills they prepare for, as a change with an undo. A higher level skips nothing: it returns test-outs for the chapters the new level covers. Placement starts from the new level. An `audience` sets whom the lessons are written for, as the learner's own choice: a new one writes the lessons ahead again while the current ones stay playable, and finished lessons stay done. The server prepares the next lessons; ask for nothing after it.",
      operationId: "updateOwnLevel",
      requestBody: {
        content: { "application/json": { schema: ownLevelChangeInputSchema } },
        required: true,
      },
      requestParams: { path: goalPathParamsSchema },
      responses: {
        ...planErrors,
        "200": {
          content: { "application/json": { schema: ownLevelChangeSchema } },
          description:
            "The new level, with the foundations added or the test-outs offered, and the audience switch it made",
        },
        "409": planChangedWhileSavingResponse,
      },
      security: AUTHENTICATED_SECURITY,
      summary: "Change your own level or whom your lessons are written for",
      tags: ["Plans"],
    },
  },
  "/goals/{goalId}/plan/tool-choices": {
    post: {
      description:
        "The learner's answer about one or more of the plan's tools: they have it, they'll set it up on their device, or they'll go without (examples only, no practice on their own computer). Setting a tool up adds a short setup lesson for that tool and device right before the first chapter that uses it; a setup lesson nobody has needed yet answers 202 with the run writing it, nothing applied: follow it, then send the same choice again. Any other answer takes back a setup lesson an earlier answer added. It re-plans from today and can be undone like any plan change. 422 PLAN_CHANGE_INVALID with reason unknownTool when a tool isn't in the plan.",
      operationId: "createPlanToolChoice",
      requestBody: {
        content: { "application/json": { schema: planToolChoiceInputSchema } },
        required: true,
      },
      requestParams: { path: goalPathParamsSchema },
      responses: {
        ...planErrors,
        "200": {
          content: { "application/json": { schema: planChangeResultSchema } },
          description: "The applied change",
        },
        "202": contentWritingResponse("A run is writing the setup lessons; nothing is applied yet"),
        "409": planChangedWhileSavingResponse,
        "422": planChangeInvalidResponse,
      },
      security: AUTHENTICATED_SECURITY,
      summary: "Choose how to use a plan's tools",
      tags: ["Plans"],
    },
  },
  "/plan-links/{planId}": {
    get: {
      description:
        "What a shared plan link shows anyone: the subject (a public course or exam) and the plan's shape, never who made it, their dates, pace, answers or progress. The owner is told the link is theirs. Not for indexing.",
      operationId: "getPlanLink",
      requestParams: { path: planLinkPathParamsSchema },
      responses: {
        "200": {
          content: { "application/json": { schema: planLinkResponseSchema } },
          description: "The plan's outline",
        },
        "400": validationErrorResponse,
        "404": notFoundResponse,
      },
      security: OPTIONAL_AUTHENTICATION_SECURITY,
      summary: "Get a plan link",
      tags: ["Plans"],
    },
  },
  "/plan-links/{planId}/goals": {
    post: {
      description:
        "Starts the viewer's own goal from a plan link: the same kind, subject and exam, and the plan's public structure planned at the viewer's time. A new goal's run starts writing ahead what its plan needs (placement's questions, the first lessons); follow it through GET /goals/{goalId}/onboarding (`generationId`), or POST /goals/{goalId}/generations when it didn't start. Guests can start one. The owner gets their goal back (200). 422 PLAN_LINK_TITLE_REQUIRED when the plan has no public subject and no title was sent.",
      operationId: "createGoalFromPlanLink",
      requestBody: {
        content: { "application/json": { schema: planLinkStartInputSchema } },
        required: true,
      },
      requestParams: { path: planLinkPathParamsSchema },
      responses: {
        ...planErrors,
        "200": {
          content: { "application/json": { schema: goalResponseSchema } },
          description: "The owner's goal",
        },
        "201": {
          content: { "application/json": { schema: goalResponseSchema } },
          description: "The new goal",
        },
        "403": guestRefusalResponse,
        "422": unprocessableEntityResponse,
        "429": tooManyRequestsResponse,
      },
      security: AUTHENTICATED_SECURITY,
      summary: "Start a goal from a plan link",
      tags: ["Plans"],
    },
  },
};
