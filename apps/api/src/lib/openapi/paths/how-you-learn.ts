import { sayingEditSchema, sayingInputSchema } from "@zoonk/core/profile/sayings/saying-contract";
import { sayingPathParamsSchema } from "../schemas/paths";
import {
  authenticatedErrors,
  authenticatedResourceErrors,
  errorResponse,
  jsonBody,
  jsonResponse,
  unauthorizedResponse,
} from "../schemas/responses";
import { howYouLearnResponseSchema, sayingResponseSchema } from "../schemas/sayings";

export const howYouLearnPaths = {
  "/me/how-you-learn": {
    get: {
      description: "The learner's own sentences about how they learn.",
      operationId: "getHowYouLearn",
      responses: {
        "200": jsonResponse(howYouLearnResponseSchema, "Current sayings"),
        "401": unauthorizedResponse,
      },
      summary: "Get how the current learner learns",
    },
  },
  "/me/sayings": {
    post: {
      description: "Saves a sentence the learner wrote about how they learn, word for word.",
      operationId: "createSaying",
      requestBody: jsonBody(sayingInputSchema),
      responses: {
        "201": jsonResponse(sayingResponseSchema, "The saved saying"),
        ...authenticatedErrors,
        "404": errorResponse("The goal isn't the learner's"),
      },
      summary: "Add a saying",
    },
  },
  "/me/sayings/{sayingId}": {
    delete: {
      description: "Removes one of the learner's sayings from everything that reads it.",
      operationId: "deleteSaying",
      requestParams: { path: sayingPathParamsSchema },
      responses: { "204": { description: "Removed" }, ...authenticatedResourceErrors },
      summary: "Remove a saying",
    },
    patch: {
      description: "Replaces the words of one of the learner's sayings with what they wrote now.",
      operationId: "updateSaying",
      requestBody: jsonBody(sayingEditSchema),
      requestParams: { path: sayingPathParamsSchema },
      responses: {
        "200": jsonResponse(sayingResponseSchema, "The changed saying"),
        ...authenticatedResourceErrors,
      },
      summary: "Edit a saying",
    },
  },
};
