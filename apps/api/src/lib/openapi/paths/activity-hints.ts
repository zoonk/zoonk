import {
  activityHintInputSchema,
  activityHintSchema,
} from "@zoonk/core/library/activities/hints/activity-hint-contract";
import {
  conflictResponse,
  notFoundResponse,
  serviceUnavailableResponse,
  smallAiHelpRefusalResponses,
  unauthorizedResponse,
  unprocessableEntityResponse,
  validationErrorResponse,
} from "../schemas/responses";
import { stepPathParamsSchema } from "../schemas/steps";
import { AUTHENTICATED_SECURITY } from "../security";

export const activityHintPaths = {
  "/steps/{stepId}/hints": {
    post: {
      description:
        "Writes a hint about the learner's own work on a code runner or SQL playground screen: where to look next, never the solution. It's private and never stored. Each tap sends a new `requestId`; a repeated one returns 409 without a hint, so a retry never asks the model twice.",
      operationId: "createStepHint",
      requestBody: {
        content: { "application/json": { schema: activityHintInputSchema } },
        required: true,
      },
      requestParams: { path: stepPathParamsSchema },
      responses: {
        "200": {
          content: { "application/json": { schema: activityHintSchema } },
          description: "The hint and the place it's about",
        },
        "400": validationErrorResponse,
        "401": unauthorizedResponse,
        "404": notFoundResponse,
        "409": { ...conflictResponse, description: "That `requestId` already asked for a hint" },
        "422": unprocessableEntityResponse,
        "503": {
          ...serviceUnavailableResponse,
          description: "No hint could be written, and its use was given back",
        },
        ...smallAiHelpRefusalResponses,
      },
      security: AUTHENTICATED_SECURITY,
      summary: "Hint at the next move on a code exercise",
      tags: ["Library lessons"],
    },
  },
};
