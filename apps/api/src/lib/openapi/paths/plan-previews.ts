import { pathChangeInputSchema } from "@zoonk/core/plans/path-plan-contract";
import { pathChangePreviewSchema } from "@zoonk/core/plans/plan-path-view-contract";
import { goalPathParamsSchema } from "../schemas/paths";
import {
  planChangedWhileSavingResponse,
  planDateChangeInvalidResponse,
} from "../schemas/plan-errors";
import { authenticatedResourceErrors, jsonBody, jsonResponse } from "../schemas/responses";

export const planPreviewPaths = {
  "/goals/{goalId}/plan/change-previews": {
    post: {
      description:
        "Returns the lessons added and removed and the affected topics for a proposed content or exam-date edit. Nothing is saved.",
      operationId: "previewPlanChange",
      requestBody: jsonBody(pathChangeInputSchema),
      requestParams: { path: goalPathParamsSchema },
      responses: {
        "200": jsonResponse(pathChangePreviewSchema, "What the change would do"),
        ...authenticatedResourceErrors,
        "409": planChangedWhileSavingResponse,
        "422": planDateChangeInvalidResponse,
      },
      summary: "Preview a plan change",
    },
  },
};
