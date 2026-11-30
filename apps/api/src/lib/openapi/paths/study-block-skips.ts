import {
  setStudyBlockSkippedBodySchema,
  studyBlockSkipResultSchema,
} from "@zoonk/core/sessions/set-study-block-skipped-contract";
import { studyClientFeaturesParams } from "../../study-client-features";
import { goalPathParamsSchema } from "../schemas/paths";
import {
  jsonResponse,
  notFoundResponse,
  unauthorizedResponse,
  validationErrorResponse,
} from "../schemas/responses";
import { AUTHENTICATED_SECURITY } from "../security";

export const studyBlockSkipPaths = {
  "/goals/{goalId}/study-sessions/block-skips": {
    post: {
      description:
        "Skips a study block for the learner's day or puts it back. A partially answered review, practice or mistake drill is settled. A changed day, block reference or skip revision leaves the block unchanged.",
      operationId: "setStudyBlockSkipped",
      requestBody: {
        content: { "application/json": { schema: setStudyBlockSkippedBodySchema } },
        required: true,
      },
      requestParams: { path: goalPathParamsSchema, ...studyClientFeaturesParams },
      responses: {
        "200": jsonResponse(studyBlockSkipResultSchema, "The outcome of the requested skip change"),
        "400": validationErrorResponse,
        "401": unauthorizedResponse,
        "404": notFoundResponse,
      },
      security: AUTHENTICATED_SECURITY,
      summary: "Skip or put back a study block",
      tags: ["Study sessions"],
    },
  },
};
