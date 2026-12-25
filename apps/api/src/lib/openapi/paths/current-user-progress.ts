import {
  currentUserActivityResponseSchema,
  currentUserEnergyResponseSchema,
  currentUserLevelResponseSchema,
  currentUserProgressResponseSchema,
  currentUserScorePatternsResponseSchema,
  currentUserScoreResponseSchema,
} from "../schemas/current-user-progress";
import { jsonResponse, unauthorizedResponse } from "../schemas/responses";

const requestTimeZoneDescription =
  "Calendar boundaries use the validated timezone resolved from the request and fall back to UTC.";

export const currentUserProgressPaths = {
  "/me/progress": {
    get: {
      description: `Compact progress totals for Home and overview surfaces. ${requestTimeZoneDescription}`,
      operationId: "getCurrentUserProgress",
      responses: {
        "200": jsonResponse(currentUserProgressResponseSchema, "Current learner progress summary"),
        "401": unauthorizedResponse,
      },
      summary: "Get current learner progress",
    },
  },
  "/me/progress/activity": {
    get: {
      description: `Lifetime activity totals and a bounded 53-week completion calendar. ${requestTimeZoneDescription}`,
      operationId: "getCurrentUserActivity",
      responses: {
        "200": jsonResponse(currentUserActivityResponseSchema, "Current learner activity"),
        "401": unauthorizedResponse,
      },
      summary: "Get current learner activity",
    },
  },
  "/me/progress/energy": {
    get: {
      description: `Current Energy, a bounded 53-week timeline, and lifetime insights. ${requestTimeZoneDescription}`,
      operationId: "getCurrentUserEnergy",
      responses: {
        "200": jsonResponse(currentUserEnergyResponseSchema, "Current learner Energy"),
        "401": unauthorizedResponse,
      },
      summary: "Get current learner Energy",
    },
  },
  "/me/progress/level": {
    get: {
      operationId: "getCurrentUserLevel",
      responses: {
        "200": jsonResponse(currentUserLevelResponseSchema, "Current learner belt and level"),
        "401": unauthorizedResponse,
      },
      summary: "Get current learner level",
    },
  },
  "/me/progress/score": {
    get: {
      description: `Weighted Score and bounded 90-day weekly history. ${requestTimeZoneDescription}`,
      operationId: "getCurrentUserScore",
      responses: {
        "200": jsonResponse(currentUserScoreResponseSchema, "Current learner Score"),
        "401": unauthorizedResponse,
      },
      summary: "Get current learner Score",
    },
  },
  "/me/progress/score/patterns": {
    get: {
      description: `Complete weekday and daypart breakdowns for the bounded 90-day Score window. ${requestTimeZoneDescription}`,
      operationId: "getCurrentUserScorePatterns",
      responses: {
        "200": jsonResponse(
          currentUserScorePatternsResponseSchema,
          "Current learner Score patterns",
        ),
        "401": unauthorizedResponse,
      },
      summary: "Get current learner Score patterns",
    },
  },
};
