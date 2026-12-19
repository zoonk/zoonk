import { pathBasesAdviceSchema } from "@zoonk/core/plans/plan-bases-advice-contract";
import { goalPathParamsSchema } from "../schemas/paths";
import { authenticatedResourceErrors, jsonResponse } from "../schemas/responses";

export const planAdvicePaths = {
  "/goals/{goalId}/plan/bases-advice": {
    post: {
      description:
        "Returns the recommendation for prerequisite topics. Ready is false while the plan is being built. When ready, the recommendation is the first lessons of each prerequisite.",
      operationId: "createPlanBasesAdvice",
      requestParams: { path: goalPathParamsSchema },
      responses: {
        ...authenticatedResourceErrors,
        "200": jsonResponse(pathBasesAdviceSchema, "What the app recommends for the plan's bases"),
      },
      summary: "Get a recommendation for a plan's bases",
    },
  },
};
