import { todayStudySessionInputSchema } from "@zoonk/core/sessions/contract";
import { studySessionErrorCodes } from "../../study-session-errors";
import { todayErrorCodes } from "../../today-errors";
import { authenticatedErrors, errorResponse, jsonResponse } from "../schemas/responses";
import { todayResponseSchema } from "../schemas/today";

export const todayPaths = {
  "/today": {
    get: {
      deprecated: true,
      description:
        "For apps built from v2.13.0; `GET /learn` replaces it. What comes next, the goal's missions and the learner-local week. The active goal is used when no goal is specified. The read uses `timeZone` when supplied and makes no changes.",
      operationId: "getToday",
      requestParams: { query: todayStudySessionInputSchema },
      responses: {
        "200": jsonResponse(todayResponseSchema, "Today"),
        ...authenticatedErrors,
        "404": errorResponse(
          `The goal doesn't exist, or the learner has no active goal yet (only quick explanations count as none: they have no day to plan). Error code without a goal: ${todayErrorCodes.noGoal}.`,
        ),
        "409": errorResponse(
          `The goal is paused, completed or archived (${studySessionErrorCodes.goalNotActive}), or its plan isn't ready (${todayErrorCodes.planNotReady}, with the goal in \`details\`): either its plan hasn't been shown yet (\`planRevealed\` false on \`GET /goals/{goalId}/onboarding\`, whose \`firstLesson\` the learner can start meanwhile), or the plan is still being built and a later request gets it. Setup questions the learner left never cause it.`,
        ),
      },
      summary: "Get Today",
    },
  },
};
