import {
  studySessionSummaryVisitInputSchema,
  studySessionSummaryVisitSchema,
} from "@zoonk/core/sessions/summary-visit-contract";
import { studySessionErrorCodes } from "../../study-session-errors";
import { studySessionPathParamsSchema } from "../schemas/paths";
import {
  conflictResponse,
  jsonResponse,
  notFoundResponse,
  unauthorizedResponse,
  validationErrorResponse,
} from "../schemas/responses";
import { AUTHENTICATED_SECURITY } from "../security";

export const studySummaryVisitPaths = {
  "/study-sessions/{sessionId}/summary/visit": {
    post: {
      description:
        "Records the first visit for the session's current stop or for the finished day across the learner's sessions on that local date. Retrying the winning visit ID returns the same result while that summary is eligible.",
      operationId: "createStudySessionSummaryVisit",
      requestBody: {
        content: { "application/json": { schema: studySessionSummaryVisitInputSchema } },
        required: true,
      },
      requestParams: { path: studySessionPathParamsSchema },
      responses: {
        "200": jsonResponse(studySessionSummaryVisitSchema, "The summary visit result"),
        "400": validationErrorResponse,
        "401": unauthorizedResponse,
        "404": notFoundResponse,
        "409": {
          ...conflictResponse,
          description: `The requested summary is unavailable for the session's current state (${studySessionErrorCodes.summaryNotReady})`,
        },
      },
      security: AUTHENTICATED_SECURITY,
      summary: "Record a study session summary visit",
      tags: ["Study sessions"],
    },
  },
};
