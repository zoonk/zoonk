import { spokenAnswerGradeSchema } from "@zoonk/core/library/language/spoken-answer-contract";
import { spokenAnswerRequestSchema } from "../schemas/language";
import {
  notFoundResponse,
  smallAiHelpRefusalResponses,
  unauthorizedResponse,
  unprocessableEntityResponse,
  validationErrorResponse,
} from "../schemas/responses";
import { stepPathParamsSchema } from "../schemas/steps";
import { AUTHENTICATED_SECURITY } from "../security";

export const languagePaths = {
  "/steps/{stepId}/spoken-answers": {
    post: {
      description:
        "Grades a \"say it out loud\" screen: transcribes the recording as said, compares it with the expected sentence word by word, explains at most two words that didn't match in the learner's language (shared with everyone who says the same thing) and records the answer. An answer to a screen that already has a right answer in its progress window, or a miss after three misses there, is graded and returned without recording an attempt, mistake, pronunciation review or language evidence; `attemptId` then identifies the saved answer that closed the screen. A wrong take is held instead of recorded, with its `disputeId`, until the learner's next step in the lesson counts it (or an hour passes), so `POST /spoken-takes/{takeId}/dispute` can take it back. An accent never blocks progress. The audio is only used for grading, and kept only if the learner disputes the take and sends it.",
      operationId: "createSpokenAnswer",
      requestBody: {
        content: { "multipart/form-data": { schema: spokenAnswerRequestSchema } },
        required: true,
      },
      requestParams: { path: stepPathParamsSchema },
      responses: {
        "200": {
          content: { "application/json": { schema: spokenAnswerGradeSchema } },
          description: "What we heard and how each word came out",
        },
        "400": validationErrorResponse,
        "401": unauthorizedResponse,
        "404": notFoundResponse,
        "422": {
          ...unprocessableEntityResponse,
          description:
            "`NO_SPEECH` when no words were heard. `MISSED_START` when `micStartupMs` shows the microphone started too late to hear the opening words, or the whole short sentence. Neither outcome records or scores the take.",
        },
        ...smallAiHelpRefusalResponses,
      },
      security: AUTHENTICATED_SECURITY,
      summary: "Answer a speaking screen",
      tags: ["Language"],
    },
  },
};
