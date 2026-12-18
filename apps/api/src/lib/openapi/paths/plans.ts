import { onboardingMissionsResponseSchema } from "@zoonk/core/onboarding-missions/onboarding-missions-contract";
import { changeChapterLessonsSchema } from "@zoonk/core/plans/chapter-lessons-contract";
import { ownLevelChangeInputSchema } from "@zoonk/core/plans/own-level-contract";
import { pathChangeInputSchema } from "@zoonk/core/plans/path-plan-contract";
import { planAdditionSchema } from "@zoonk/core/plans/plan-addition-contract";
import { pathChangeDecisionInputSchema } from "@zoonk/core/plans/plan-decision-contract";
import { pathLinkStartInputSchema } from "@zoonk/core/plans/plan-link-contract";
import { pathChangeViewSchema } from "@zoonk/core/plans/plan-path-view-contract";
import { planToolChoiceInputSchema } from "@zoonk/core/plans/plan-tool-choice-contract";
import { contentWritingResponse } from "../schemas/content-writing";
import { goalStartResponseSchema } from "../schemas/goals";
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
        "The learning path by stage, including chapter progress, what closes each block, what the learner skipped, the next lesson, areas of study and changes awaiting a decision.",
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
  "/goals/{goalId}/plan/additions": {
    post: {
      description:
        "Brings back one row of the plan's `skipped`, or one lesson of a row: what the learner skipped, what a test found known, a subject or a basic left out. Its lessons go back to the chapter they came from. A key the plan no longer lists changes nothing.",
      operationId: "addBackToPlan",
      requestBody: {
        content: { "application/json": { schema: planAdditionSchema } },
        required: true,
      },
      requestParams: { path: goalPathParamsSchema },
      responses: {
        ...planErrors,
        "200": {
          content: { "application/json": { schema: onboardingMissionsResponseSchema } },
          description:
            "It's back in the plan; the onboarding missions after it, `finished` naming those it finished",
        },
        "409": planChangedWhileSavingResponse,
      },
      security: AUTHENTICATED_SECURITY,
      summary: "Add back what the plan left out",
      tags: ["Plans"],
    },
  },
  "/goals/{goalId}/plan/changes": {
    post: {
      description:
        "Changes what the learner studies or sets an exam date. The effect counts lessons added and removed and names affected topics. Applying a change prepares the lessons it brings into the next blocks.",
      operationId: "createPlanChange",
      requestBody: {
        content: { "application/json": { schema: pathChangeInputSchema } },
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
        "Accepts, declines or undoes a change. An acceptance includes the quote for the effect the learner saw. If the effect has since changed, the response returns the current proposal for another decision. A change that is no longer available returns 409.",
      operationId: "decidePlanChange",
      requestBody: {
        content: { "application/json": { schema: pathChangeDecisionInputSchema } },
        required: true,
      },
      requestParams: { path: planChangePathParamsSchema },
      responses: {
        ...planErrors,
        "200": {
          content: { "application/json": { schema: pathChangeViewSchema } },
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
  "/goals/{goalId}/plan/chapter-lessons": {
    post: {
      description:
        "Applies the lessonChange quote from a goal chapter or language unit. Adds its omitted lessons in order or undoes that selection. Finished lessons keep their progress. A stale quote returns 409.",
      operationId: "changeChapterLessons",
      requestBody: {
        content: { "application/json": { schema: changeChapterLessonsSchema } },
        required: true,
      },
      requestParams: { path: goalPathParamsSchema },
      responses: {
        ...planErrors,
        "204": { description: "The plan changed" },
        "409": planChangedWhileSavingResponse,
      },
      security: AUTHENTICATED_SECURITY,
      summary: "Add or undo a chapter’s lessons",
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
        "The learner's answer about one or more of the plan's tools: they have it, they'll set it up on their device, or they'll go without (examples only, no practice on their own computer). Setting a tool up adds a short setup lesson for that tool and device right before the first chapter that uses it; a setup lesson nobody has needed yet answers 202 with the run writing it, nothing applied: follow it, then send the same choice again. Any other answer takes back a setup lesson an earlier answer added. The choice can be undone like any plan change. 422 PLAN_CHANGE_INVALID with reason unknownTool when a tool isn't in the plan.",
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
        "Starts a goal from a shared plan’s public outline. The owner receives their own goal, and a learner whose copy of this plan is still active receives that one. For an exam, targetDate sets the exam date. A link without a public subject requires a title. The new goal’s preparation run is available on its onboarding view.",
      operationId: "createGoalFromPlanLink",
      requestBody: {
        content: {
          "application/json": {
            schema: pathLinkStartInputSchema.meta({ id: "PlanLinkStartInput" }),
          },
        },
        required: true,
      },
      requestParams: { path: planLinkPathParamsSchema },
      responses: {
        ...planErrors,
        "200": {
          content: { "application/json": { schema: goalStartResponseSchema } },
          description: "The learner's existing goal from this plan",
        },
        "201": {
          content: { "application/json": { schema: goalStartResponseSchema } },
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
