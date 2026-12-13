import { pathBasesAdviceSchema } from "@zoonk/core/plans/plan-bases-advice-contract";
import { goalPathParamsSchema } from "../schemas/paths";
import {
  notFoundResponse,
  unauthorizedResponse,
  validationErrorResponse,
} from "../schemas/responses";
import { AUTHENTICATED_SECURITY } from "../security";

const planErrors = {
  "400": validationErrorResponse,
  "401": unauthorizedResponse,
  "404": notFoundResponse,
} as const;

export const planAdvicePaths = {
  "/goals/{goalId}/plan/bases-advice": {
    post: {
      description:
        "Returns the recommendation for prerequisite topics. Ready is false while the plan is being built. When ready, the recommendation is the first lessons of each prerequisite.",
      operationId: "createPlanBasesAdvice",
      requestParams: { path: goalPathParamsSchema },
      responses: {
        ...planErrors,
        "200": {
          content: { "application/json": { schema: pathBasesAdviceSchema } },
          description: "What the app recommends for the plan's bases",
        },
      },
      security: AUTHENTICATED_SECURITY,
      summary: "Get a recommendation for a plan's bases",
      tags: ["Plans"],
    },
  },
};
