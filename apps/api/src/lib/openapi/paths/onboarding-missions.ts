import {
  onboardingMissionSkipsInputSchema,
  onboardingMissionsResponseSchema,
  onboardingSkipKeySchema,
} from "@zoonk/core/onboarding-missions/onboarding-missions-contract";
import { z } from "zod";
import {
  authenticatedErrors,
  errorResponse,
  jsonBody,
  jsonResponse,
  unauthorizedResponse,
} from "../schemas/responses";

const endedResponse = errorResponse(
  "The learner has no onboarding missions, or they already ended (`CONFLICT`)",
);

const skipErrors = { ...authenticatedErrors, "409": endedResponse } as const;

export const onboardingMissionPaths = {
  "/onboarding-missions": {
    get: {
      description:
        "The signed-in learner's onboarding missions (guests included), with where each open step leads for their current goal. Reading changes nothing.",
      operationId: "getOnboardingMissions",
      responses: {
        "200": jsonResponse(onboardingMissionsResponseSchema, "The learner's onboarding missions"),
        "401": unauthorizedResponse,
      },
      summary: "Get onboarding missions",
    },
  },
  "/onboarding-missions/skips": {
    post: {
      description:
        "Skips onboarding missions or steps. A step the learner already did stays done. Once every mission is done or skipped the missions end and `onboardingMissions` is null; daily missions start the learner's next local day.",
      operationId: "skipOnboardingMissions",
      requestBody: jsonBody(onboardingMissionSkipsInputSchema),
      responses: {
        "200": jsonResponse(onboardingMissionsResponseSchema, "The missions after the skip"),
        ...skipErrors,
      },
      summary: "Skip onboarding missions",
    },
  },
  "/onboarding-missions/skips/{key}": {
    delete: {
      description:
        "Brings back a skipped mission with its steps, or a skipped step, while the missions last. A step brought back from a skipped mission leaves that mission's other steps skipped.",
      operationId: "restoreOnboardingMissionSkip",
      requestParams: { path: z.object({ key: onboardingSkipKeySchema }) },
      responses: {
        "200": jsonResponse(onboardingMissionsResponseSchema, "The missions after the restore"),
        ...skipErrors,
      },
      summary: "Bring back a skipped onboarding mission",
    },
  },
};
