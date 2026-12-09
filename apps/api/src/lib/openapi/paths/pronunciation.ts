import {
  pronunciationAnswerGradeSchema,
  pronunciationReviewsViewSchema,
  pronunciationRoundInputSchema,
  pronunciationRoundResultSchema,
} from "@zoonk/core/language/pronunciation/pronunciation-contract";
import { activityMissionsSchema } from "../schemas/activity";
import { goalPathParamsSchema } from "../schemas/paths";
import {
  pronunciationAnswerRequestSchema,
  pronunciationReviewPathParamsSchema,
  pronunciationRoundPathParamsSchema,
} from "../schemas/pronunciation";
import {
  jsonResponse,
  notFoundResponse,
  smallAiHelpRefusalResponses,
  unauthorizedResponse,
  unprocessableEntityResponse,
  validationErrorResponse,
} from "../schemas/responses";
import { AUTHENTICATED_SECURITY } from "../security";

const pronunciationRoundResultResponseSchema = pronunciationRoundResultSchema
  .extend({ missionMoment: activityMissionsSchema.nullable() })
  .meta({ ...pronunciationRoundResultSchema.meta() });

const errorResponses = {
  "400": validationErrorResponse,
  "401": unauthorizedResponse,
  "404": notFoundResponse,
  "422": unprocessableEntityResponse,
};

const common = { security: AUTHENTICATED_SECURITY, tags: ["Language"] };

export const pronunciationPaths = {
  "/goals/{goalId}/pronunciation-reviews": {
    get: {
      ...common,
      description:
        "Words a language goal's learner mispronounced in spoken answers that are due to be said again today, a round's worth at a time, each inside the sentence it was missed in: the sentence split around the word, a native recording of the sentence, its romanization, and the word's respelling and sound tip for the learner's language. `NOT_LANGUAGE` for other goals.",
      operationId: "listPronunciationReviews",
      requestParams: { path: goalPathParamsSchema },
      responses: {
        "200": jsonResponse(pronunciationReviewsViewSchema, "The sentences to say again"),
        ...errorResponses,
      },
      summary: "List pronunciation reviews",
    },
  },
  "/pronunciation-reviews/{reviewId}/answers": {
    post: {
      ...common,
      description:
        "The learner said a review's sentence. Only the review's word is graded, every time it appears: an audio model judges whether a listener would recognize it, not the accent (falling back to transcription). The answer counts as time spoken in the language, and the word comes back after 1, 3 then 7 days while it's said right, or tomorrow again when it isn't. `NO_SPEECH` when no words were heard, or only the review's word without the rest of the sentence. `MISSED_START` when `micStartupMs` shows the microphone started too late to hear the opening words and the review's word wasn't heard right. Neither outcome records or schedules anything. A wrong take is held, with its `disputeId`, until the word is said again, the round ends or an hour passes, so `POST /spoken-takes/{takeId}/dispute` can take it back. The audio is kept only if the learner disputes the take and sends it.",
      operationId: "answerPronunciationReview",
      requestBody: {
        content: { "multipart/form-data": { schema: pronunciationAnswerRequestSchema } },
        required: true,
      },
      requestParams: { path: pronunciationReviewPathParamsSchema },
      responses: {
        "200": jsonResponse(
          pronunciationAnswerGradeSchema,
          "How each occurrence of the word was heard",
        ),
        ...smallAiHelpRefusalResponses,
        ...errorResponses,
      },
      summary: "Say a review's sentence",
    },
  },
  "/pronunciation-rounds/{roundId}/completions": {
    post: {
      ...common,
      description:
        "Counts a finished round of pronunciation reviews like any practice: Brain Power, today's time and answers, Energy and the activity ledger, after its last held take. Repeating it returns the same result.",
      operationId: "completePronunciationRound",
      requestBody: {
        content: { "application/json": { schema: pronunciationRoundInputSchema } },
        required: true,
      },
      requestParams: { path: pronunciationRoundPathParamsSchema },
      responses: {
        "200": jsonResponse(pronunciationRoundResultResponseSchema, "What the round earned"),
        ...errorResponses,
      },
      summary: "Finish a pronunciation round",
    },
  },
};
