import {
  activityHintInputSchema,
  activityHintSchema,
} from "@zoonk/core/library/activities/hints/activity-hint-contract";
import {
  authenticatedResourceErrors,
  errorResponse,
  jsonBody,
  jsonResponse,
  smallAiHelpRefusalResponses,
  unprocessableEntityResponse,
} from "../schemas/responses";
import { stepPathParamsSchema } from "../schemas/steps";

export const activityHintPaths = {
  "/steps/{stepId}/hints": {
    post: {
      description:
        "Writes a hint about the learner's own work on a code runner or SQL playground screen: where to look next, never the solution. It's private and never stored. Each tap sends a new `requestId`; a repeated one returns 409 without a hint, so a retry never asks the model twice.",
      operationId: "createStepHint",
      requestBody: jsonBody(activityHintInputSchema),
      requestParams: { path: stepPathParamsSchema },
      responses: {
        "200": jsonResponse(activityHintSchema, "The hint and the place it's about"),
        ...authenticatedResourceErrors,
        "409": errorResponse("That `requestId` already asked for a hint"),
        "422": unprocessableEntityResponse,
        "503": errorResponse("No hint could be written, and its use was given back"),
        ...smallAiHelpRefusalResponses,
      },
      summary: "Hint at the next move on a code exercise",
    },
  },
};
