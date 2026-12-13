import {
  focusTestControlsInputSchema,
  focusTestSummarySchema,
  placementSittingInputSchema,
} from "@zoonk/core/learner/placement/focus-test-contract";
import {
  placementAnswerInputSchema,
  placementCompletionInputSchema,
} from "@zoonk/core/learner/placement/placement-contract";
import {
  placementAnswerResponseSchema,
  placementCompletionResponseSchema,
  placementResponseSchema,
} from "../schemas/learner";
import { goalPathParamsSchema } from "../schemas/paths";
import {
  conflictResponse,
  notFoundResponse,
  unauthorizedResponse,
  unprocessableEntityResponse,
  validationErrorResponse,
} from "../schemas/responses";
import { AUTHENTICATED_SECURITY } from "../security";

const learnerErrors = {
  "400": validationErrorResponse,
  "401": unauthorizedResponse,
  "404": notFoundResponse,
} as const;

export const placementPaths = {
  "/goals/{goalId}/placement": {
    get: {
      description:
        "Each phase's and each area's starting point, and what to do next (`status`). A course attempt follows fixed parts in plan order, with up to twelve questions in each part. An exam's Focus test asks questions in a separate sitting. Before the goal's skill map exists, `status` is `preparing` and `complete` is false.",
      operationId: "getGoalPlacement",
      requestParams: { path: goalPathParamsSchema },
      responses: {
        ...learnerErrors,
        "200": {
          content: { "application/json": { schema: placementResponseSchema } },
          description: "The goal's placement",
        },
      },
      security: AUTHENTICATED_SECURITY,
      summary: "Get a goal's placement",
      tags: ["Learner"],
    },
    patch: {
      description:
        "The learner's own switch on an exam goal's Focus test: `suggestion: dismissed` stops Today's suggestion of the test. 404 for a goal that isn't an exam.",
      operationId: "updateGoalFocusTest",
      requestBody: {
        content: { "application/json": { schema: focusTestControlsInputSchema } },
        required: true,
      },
      requestParams: { path: goalPathParamsSchema },
      responses: {
        ...learnerErrors,
        "200": {
          content: { "application/json": { schema: focusTestSummarySchema } },
          description: "The Focus test as the plan's row shows it",
        },
      },
      security: AUTHENTICATED_SECURITY,
      summary: "Change a Focus test's session questions or suggestion",
      tags: ["Learner"],
    },
  },
  "/goals/{goalId}/placement/answers": {
    post: {
      description:
        "Grades one placement answer, including \"I don't know yet\", and returns the updated placement with the next question. Placement answers never go to the mistakes notebook. An exam goal's Focus test gives no feedback on answers (`isCorrect` is still returned); an item the learner already answered in the test is not recorded again, so a retry is safe; once the returned `status` is `done`, the open sitting asks nothing more: close it with POST /goals/{goalId}/placement/completion.",
      operationId: "createPlacementAnswer",
      requestBody: {
        content: { "application/json": { schema: placementAnswerInputSchema } },
        required: true,
      },
      requestParams: { path: goalPathParamsSchema },
      responses: {
        ...learnerErrors,
        "200": {
          content: { "application/json": { schema: placementAnswerResponseSchema } },
          description: "The graded answer and the updated placement",
        },
        "422": unprocessableEntityResponse,
      },
      security: AUTHENTICATED_SECURITY,
      summary: "Answer a placement question",
      tags: ["Learner"],
    },
  },
  "/goals/{goalId}/placement/completion": {
    post: {
      description:
        "Ends placement at any time. Skills placement is sure about become known and the plan skips what they cover. With fromScratch, nothing changes and every phase and area starts at its beginning. For an exam goal it closes the open Focus test sitting and returns the test with its result (`focusTest.checkpoint`); with no sitting and no answer it postpones the test (\"Skip\"): sessions ask no test questions until it starts; on a plan the learner has seen, a focus the answers suggest arrives as a proposed plan change (`source: focusTest`), never applied by itself; and `fromScratch` is refused with 422. Finishing before the goal's skill map exists places nothing: `complete` is false. The lesson the plan now opens with starts being written, counted as its start like opening it, so it's ready when the learner reaches it; for a learner with an account, the rest of the open set's lessons and the first lesson of each of the two sets after it are written too.",
      operationId: "completeGoalPlacement",
      requestBody: {
        content: { "application/json": { schema: placementCompletionInputSchema } },
        required: true,
      },
      requestParams: { path: goalPathParamsSchema },
      responses: {
        ...learnerErrors,
        "200": {
          content: { "application/json": { schema: placementCompletionResponseSchema } },
          description: "Where each phase and area starts",
        },
        "409": conflictResponse,
        "422": unprocessableEntityResponse,
      },
      security: AUTHENTICATED_SECURITY,
      summary: "Finish a goal's placement",
      tags: ["Learner"],
    },
  },
  "/goals/{goalId}/placement/sittings": {
    post: {
      description:
        "Starts or resumes a course placement attempt. The default is quick. A quick attempt can continue as the whole course without repeating its first part. For an exam goal, opens the sitting `focusTest.offer` describes, whose number of questions is fixed then (`sitting.questions`), and turns the test's session questions on. Asking again while a sitting is open returns that sitting. A learner whose plan wrote no test questions (they started from scratch) gets them written now, free: the state comes back `waitingForQuestions`; ask GET /goals/{goalId}/placement again soon. Every sitting is included in every plan, so it never answers a usage refusal. 404 when the goal has no test available.",
      operationId: "createPlacementSitting",
      requestBody: {
        content: { "application/json": { schema: placementSittingInputSchema } },
        required: true,
      },
      requestParams: { path: goalPathParamsSchema },
      responses: {
        ...learnerErrors,
        "200": {
          content: { "application/json": { schema: placementResponseSchema } },
          description: "The placement with its open attempt or sitting",
        },
      },
      security: AUTHENTICATED_SECURITY,
      summary: "Start a placement test or Focus test sitting",
      tags: ["Learner"],
    },
  },
};
