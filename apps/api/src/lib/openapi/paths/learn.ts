import { goalStagesSchema } from "@zoonk/core/plans/stage-contract";
import {
  studySessionTimeZoneInputSchema,
  todayStudySessionInputSchema,
} from "@zoonk/core/sessions/contract";
import { pickedStageSchema } from "@zoonk/core/view-models/learn/learn-contract";
import {
  practiceInputSchema,
  practiceViewSchema,
} from "@zoonk/core/view-models/practice/practice-contract";
import { studySessionErrorCodes } from "../../study-session-errors";
import { todayErrorCodes } from "../../today-errors";
import { learnResponseSchema } from "../schemas/learn";
import { goalPathParamsSchema, goalStagePathParamsSchema } from "../schemas/paths";
import {
  authenticatedErrors,
  authenticatedResourceErrors,
  conflictResponse,
  errorResponse,
  jsonResponse,
} from "../schemas/responses";

const notActive = `The goal is paused, completed or archived (${studySessionErrorCodes.goalNotActive})`;

export const learnPaths = {
  "/goals/{goalId}/stages": {
    get: {
      description:
        "Every stage of a goal in order, with what closes a group of them, how much of the goal is done and, for an exam, how much of each subject. It answers for a goal of any status and only reads.",
      operationId: "getGoalStages",
      requestParams: { path: goalPathParamsSchema },
      responses: {
        "200": jsonResponse(goalStagesSchema, "The goal's stages"),
        ...authenticatedResourceErrors,
        "409": {
          ...conflictResponse,
          description: `The goal's plan isn't built yet (${todayErrorCodes.planNotReady}).`,
        },
      },
      summary: "List a goal's stages",
    },
  },
  "/goals/{goalId}/stages/{stageId}": {
    get: {
      description:
        "One stage of a goal with its stops, each free to start with `POST /goals/{goalId}/stops`, and the stages around it. It only reads: looking at a stage changes nothing. A stage whose lessons were all skipped isn't found.",
      operationId: "getGoalStage",
      requestParams: { path: goalStagePathParamsSchema, query: studySessionTimeZoneInputSchema },
      responses: {
        "200": jsonResponse(pickedStageSchema, "The stage"),
        ...authenticatedResourceErrors,
        "409": {
          ...conflictResponse,
          description: `${notActive}, or its plan isn't built yet (${todayErrorCodes.planNotReady}).`,
        },
      },
      summary: "Get one stage of a goal",
    },
  },
  "/learn": {
    get: {
      description:
        "The learner's home: what comes next, the stage they're in with all its lessons, the stages around it, how much of the goal is done, its missions and the learner-local week. The active goal is used when no goal is specified. The read uses `timeZone` when supplied and makes no changes.",
      operationId: "getLearn",
      requestParams: { query: todayStudySessionInputSchema },
      responses: {
        "200": jsonResponse(learnResponseSchema, "Learn"),
        ...authenticatedErrors,
        "404": errorResponse(
          `The goal doesn't exist, or the learner has no active goal yet (only quick explanations count as none). Error code without a goal: ${todayErrorCodes.noGoal}.`,
        ),
        "409": errorResponse(
          `${notActive}, or its plan isn't ready (${todayErrorCodes.planNotReady}, with the goal in \`details\`): either it hasn't been shown yet (\`planRevealed\` false on \`GET /goals/{goalId}/onboarding\`, whose \`firstLesson\` the learner can start meanwhile), or it's still being built and a later request gets it.`,
        ),
      },
      summary: "Get Learn",
    },
  },
  "/practice": {
    get: {
      description:
        "What the learner can practice besides what comes next, each with how much its page holds: mistakes, a mock exam for an exam, calls for a language, past lessons and mind maps. The current goal is used when none is named. It only reads.",
      operationId: "getPractice",
      requestParams: { query: practiceInputSchema },
      responses: {
        "200": jsonResponse(practiceViewSchema, "Practice"),
        ...authenticatedResourceErrors,
      },
      summary: "Get Practice",
    },
  },
};
