import { onboardingMissionsResponseSchema } from "@zoonk/core/onboarding-missions/onboarding-missions-contract";
import { changeChapterLessonsSchema } from "@zoonk/core/plans/chapter-lessons-contract";
import { ownLevelChangeInputSchema } from "@zoonk/core/plans/own-level-contract";
import { pathChangeInputSchema } from "@zoonk/core/plans/path-plan-contract";
import { planAdditionSchema } from "@zoonk/core/plans/plan-addition-contract";
import { pathChangeDecisionInputSchema } from "@zoonk/core/plans/plan-decision-contract";
import { pathLinkStartInputSchema } from "@zoonk/core/plans/plan-link-contract";
import { pathChangeViewSchema } from "@zoonk/core/plans/plan-path-view-contract";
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
  authenticatedResourceErrors,
  conflictResponse,
  guestRefusalResponse,
  jsonBody,
  jsonResponse,
  notFoundResponse,
  tooManyRequestsResponse,
  unprocessableEntityResponse,
  validationErrorResponse,
} from "../schemas/responses";
import { OPTIONAL_AUTHENTICATION_SECURITY } from "../security";

export const planPaths = {
  "/goals/{goalId}/plan": {
    get: {
      description:
        "The learning path by stage, including chapter progress, what closes each block, what the learner skipped, the next lesson, areas of study and changes awaiting a decision.",
      operationId: "getGoalPlan",
      requestParams: { path: goalPathParamsSchema },
      responses: {
        ...authenticatedResourceErrors,
        "200": jsonResponse(planResponseSchema, "The plan"),
      },
      summary: "Get a goal's plan",
    },
  },
  "/goals/{goalId}/plan/additions": {
    post: {
      description:
        "Brings back one row of the plan's `skipped`, or one lesson of a row: what the learner skipped, what a test found known, a subject or a basic left out. Its lessons go back to the chapter they came from. A key the plan no longer lists changes nothing.",
      operationId: "addBackToPlan",
      requestBody: jsonBody(planAdditionSchema),
      requestParams: { path: goalPathParamsSchema },
      responses: {
        ...authenticatedResourceErrors,
        "200": jsonResponse(
          onboardingMissionsResponseSchema,
          "It's back in the plan; the onboarding missions after it, `finished` naming those it finished",
        ),
        "409": planChangedWhileSavingResponse,
      },
      summary: "Add back what the plan left out",
    },
  },
  "/goals/{goalId}/plan/changes": {
    post: {
      description:
        "Changes what the learner studies or sets an exam date. The effect counts lessons added and removed and names affected topics. Applying a change prepares the lessons it brings into the next blocks.",
      operationId: "createPlanChange",
      requestBody: jsonBody(pathChangeInputSchema),
      requestParams: { path: goalPathParamsSchema },
      responses: {
        ...authenticatedResourceErrors,
        "200": jsonResponse(planChangeResultSchema, "The applied change"),
        "409": planChangedWhileSavingResponse,
        "422": planDateChangeInvalidResponse,
      },
      summary: "Change a plan",
    },
  },
  "/goals/{goalId}/plan/changes/{changeId}": {
    post: {
      description:
        "Accepts, declines or undoes a change. An acceptance includes the quote for the effect the learner saw. If the effect has since changed, the response returns the current proposal for another decision. A change that is no longer available returns 409.",
      operationId: "decidePlanChange",
      requestBody: jsonBody(pathChangeDecisionInputSchema),
      requestParams: { path: planChangePathParamsSchema },
      responses: {
        ...authenticatedResourceErrors,
        "200": jsonResponse(pathChangeViewSchema, "The change"),
        "409": conflictResponse,
        "422": planChangeInvalidResponse,
      },
      summary: "Answer or undo a plan change",
    },
  },
  "/goals/{goalId}/plan/chapter-lessons": {
    post: {
      description:
        "Applies the lessonChange quote from a goal chapter or language unit. Adds its omitted lessons in order or undoes that selection. Finished lessons keep their progress. A stale quote returns 409.",
      operationId: "changeChapterLessons",
      requestBody: jsonBody(changeChapterLessonsSchema),
      requestParams: { path: goalPathParamsSchema },
      responses: {
        ...authenticatedResourceErrors,
        "204": { description: "The plan changed" },
        "409": planChangedWhileSavingResponse,
      },
      summary: "Add or undo a chapter’s lessons",
    },
  },
  "/goals/{goalId}/plan/own-level": {
    post: {
      description:
        "Changes the learner's own level (nothing yet, basic, intermediate or advanced) from the plan. Past work is never undone: known skills and passed test-outs stay. A lower level adds the foundations the plan left out, right before the skills they prepare for, as a change with an undo. A higher level skips nothing: it returns test-outs for the chapters the new level covers. Placement starts from the new level. An `audience` sets whom the lessons are written for, as the learner's own choice: a new one writes the lessons ahead again while the current ones stay playable, and finished lessons stay done. The server prepares the next lessons; ask for nothing after it.",
      operationId: "updateOwnLevel",
      requestBody: jsonBody(ownLevelChangeInputSchema),
      requestParams: { path: goalPathParamsSchema },
      responses: {
        ...authenticatedResourceErrors,
        "200": jsonResponse(
          ownLevelChangeSchema,
          "The new level, with the foundations added or the test-outs offered, and the audience switch it made",
        ),
        "409": planChangedWhileSavingResponse,
      },
      summary: "Change your own level or whom your lessons are written for",
    },
  },
  "/plan-links/{planId}": {
    get: {
      description:
        "What a shared plan link shows anyone: the subject (a public course or exam) and the plan's shape, never who made it, their dates, pace, answers or progress. The owner is told the link is theirs. Not for indexing.",
      operationId: "getPlanLink",
      requestParams: { path: planLinkPathParamsSchema },
      responses: {
        "200": jsonResponse(planLinkResponseSchema, "The plan's outline"),
        "400": validationErrorResponse,
        "404": notFoundResponse,
      },
      security: OPTIONAL_AUTHENTICATION_SECURITY,
      summary: "Get a plan link",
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
        ...authenticatedResourceErrors,
        "200": jsonResponse(goalStartResponseSchema, "The learner's existing goal from this plan"),
        "201": jsonResponse(goalStartResponseSchema, "The new goal"),
        "403": guestRefusalResponse,
        "422": unprocessableEntityResponse,
        "429": tooManyRequestsResponse,
      },
      summary: "Start a goal from a plan link",
    },
  },
};
