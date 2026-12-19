import { writingAttemptSchema } from "@zoonk/core/exams/essays/essay-contract";
import { writingAttemptPathParamsSchema } from "../schemas/essays";
import { authenticatedResourceErrors, jsonResponse } from "../schemas/responses";

export const writingGradePaths = {
  "/essays/attempts/{attemptId}": {
    get: {
      operationId: "getWritingAttempt",
      requestParams: { path: writingAttemptPathParamsSchema },
      responses: {
        "200": jsonResponse(
          writingAttemptSchema,
          "The learner's submitted text, question criteria and saved feedback",
        ),
        ...authenticatedResourceErrors,
      },
      summary: "Get a graded writing attempt",
    },
  },
};
