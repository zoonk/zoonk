import { profileAnswerInputSchema } from "@zoonk/core/profile/questions/profile-question-contract";
import {
  profileAnswerResponseSchema,
  profileQuestionsResponseSchema,
} from "@zoonk/core/profile/questions/profile-question-view-schemas";
import {
  authenticatedErrors,
  errorResponse,
  jsonBody,
  jsonResponse,
  unauthorizedResponse,
} from "../schemas/responses";

export const profileQuestionPaths = {
  "/me/profile-questions": {
    get: {
      description:
        "Returns all questions with localized options and the learner's saved answers. Does not write or start AI work.",
      operationId: "getCurrentUserProfileQuestions",
      responses: {
        "200": jsonResponse(
          profileQuestionsResponseSchema,
          "Localized questions and saved answers",
        ),
        "401": unauthorizedResponse,
      },
      summary: "Get the learner's optional profile questions",
    },
  },
  "/me/profile-questions/answers": {
    post: {
      description:
        "Saves or declines one question. Biography answers require memory on; conditions require explicit consent. Facts with typed text or custom tool names start sensitive until a follow-up checks them.",
      operationId: "answerCurrentUserProfileQuestion",
      requestBody: jsonBody(profileAnswerInputSchema),
      responses: {
        "200": jsonResponse(profileAnswerResponseSchema, "The saved question"),
        ...authenticatedErrors,
        "409": errorResponse("MEMORY_OFF: biography questions cannot be saved with memory off"),
        "422": errorResponse("Invalid answer, or CONSENT_REQUIRED for conditions without consent"),
      },
      summary: "Replace one optional profile answer",
    },
  },
};
