import { pathChangeInputSchema } from "@zoonk/core/plans/path-plan-contract";
import { pathChangePreviewSchema } from "@zoonk/core/plans/plan-path-view-contract";
import { goalPathParamsSchema } from "../schemas/paths";
import {
  planChangedWhileSavingResponse,
  planDateChangeInvalidResponse,
} from "../schemas/plan-errors";
import {
  notFoundResponse,
  unauthorizedResponse,
  validationErrorResponse,
} from "../schemas/responses";
import { AUTHENTICATED_SECURITY } from "../security";

export const planPreviewPaths = {
  "/goals/{goalId}/plan/change-previews": {
    post: {
      description:
        "Returns the lessons added and removed and the affected topics for a proposed content or exam-date edit. Nothing is saved.",
      operationId: "previewPlanChange",
      requestBody: {
        content: { "application/json": { schema: pathChangeInputSchema } },
        required: true,
      },
      requestParams: { path: goalPathParamsSchema },
      responses: {
        "200": {
          content: { "application/json": { schema: pathChangePreviewSchema } },
          description: "What the change would do",
        },
        "400": validationErrorResponse,
        "401": unauthorizedResponse,
        "404": notFoundResponse,
        "409": planChangedWhileSavingResponse,
        "422": planDateChangeInvalidResponse,
      },
      security: AUTHENTICATED_SECURITY,
      summary: "Preview a plan change",
      tags: ["Plans"],
    },
  },
};
