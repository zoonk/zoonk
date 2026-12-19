import { studySessionTimeZoneInputSchema } from "@zoonk/core/sessions/contract";
import { learnerSummaryResponseSchema } from "../schemas/learner-summary";
import { authenticatedErrors, jsonResponse } from "../schemas/responses";

export const learnerSummaryPaths = {
  "/me/summary": {
    get: {
      description:
        "What an app's frame shows about the learner or guest in one read: goals, buddy, the next stop and missions, places, plan, time zone and analytics settings. It never builds or changes the day. Read it again after `nextChangeAt`.",
      operationId: "getCurrentUserSummary",
      requestParams: { query: studySessionTimeZoneInputSchema },
      responses: {
        "200": jsonResponse(learnerSummaryResponseSchema, "The learner summary"),
        ...authenticatedErrors,
      },
      summary: "Get current user's summary",
    },
  },
};
