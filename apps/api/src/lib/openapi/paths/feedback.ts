import { feedbackResponseSchema, feedbackSubmissionSchema } from "../schemas/feedback";
import {
  forbiddenResponse,
  internalErrorResponse,
  jsonBody,
  jsonResponse,
  validationErrorResponse,
} from "../schemas/responses";
import { OPTIONAL_AUTHENTICATION_SECURITY } from "../security";

export const feedbackPaths = {
  "/feedback": {
    post: {
      description:
        "Stores the message with its context, plus the model and prompt version behind the content it's about when known, and emails it to the team. Anyone can send one without an email; a signed-in learner's message is linked to their account, including guests. Reports about answers that keep failing to save carry `context.reportType: saveFailure`.",
      operationId: "createFeedback",
      requestBody: jsonBody(feedbackSubmissionSchema),
      responses: {
        "200": jsonResponse(feedbackResponseSchema, "Feedback received"),
        "400": validationErrorResponse,
        "403": forbiddenResponse,
        "500": internalErrorResponse,
      },
      security: OPTIONAL_AUTHENTICATION_SECURITY,
      summary: "Submit a feedback message",
    },
  },
};
