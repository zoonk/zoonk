import {
  mistakeIdeasInputSchema,
  mistakePlaceInputSchema,
  mistakePracticeAnswerInputSchema,
  mistakePracticeFinishInputSchema,
  mistakePracticeInputSchema,
} from "@zoonk/core/mistakes/contract";
import {
  mistakeLessonSchema,
  mistakeListQuerySchema,
  mistakeListResponseSchema,
  mistakePracticeCompletionSchema,
  mistakePracticeFeedbackSchema,
  mistakePracticeResponseSchema,
} from "../schemas/mistakes";
import { mistakePathParamsSchema } from "../schemas/paths";
import {
  authenticatedResourceErrors,
  jsonBody,
  jsonResponse,
  unprocessableEntityResponse,
} from "../schemas/responses";

export const mistakePaths = {
  "/me/mistake-practice": {
    get: {
      description:
        "The round's recorded progress in answer order and its remaining original questions. A new notebook round starts with earlier learner-local days before today's misses. A block scope keeps the remaining entries from that block's frozen list in order. A mock scope includes only a finished mock's mistakes.",
      operationId: "getCurrentUserMistakePractice",
      requestParams: { query: mistakePracticeInputSchema },
      responses: {
        "200": jsonResponse(mistakePracticeResponseSchema, "The mistakes to practice"),
        ...authenticatedResourceErrors,
      },
      summary: "Practice the current learner's mistakes",
    },
  },
  "/me/mistake-practice/completions": {
    post: {
      description:
        "Counts the first answer per mistake per local day toward Brain Power, Energy, and the day's totals. Retries add no rewards. A day block completes once every assigned mistake has been answered today or can no longer be asked. A block completion can have no answer IDs.",
      operationId: "createMistakePracticeCompletion",
      requestBody: jsonBody(mistakePracticeFinishInputSchema),
      responses: {
        "200": jsonResponse(mistakePracticeCompletionSchema, "What the run earned"),
        ...authenticatedResourceErrors,
        "422": unprocessableEntityResponse,
      },
      summary: "Finish a mistake practice run",
    },
  },
  "/me/mistake-practice/ideas": {
    post: {
      operationId: "acknowledgeMistakeIdeas",
      requestBody: jsonBody(mistakeIdeasInputSchema),
      responses: {
        "204": { description: "The lesson recap was seen" },
        ...authenticatedResourceErrors,
      },
      summary: "Record a lesson recap during mistake practice",
    },
  },
  "/me/mistake-practice/place": {
    post: {
      operationId: "updateMistakePracticePlace",
      requestBody: jsonBody(mistakePlaceInputSchema),
      responses: {
        "204": { description: "The practice place was received" },
        ...authenticatedResourceErrors,
      },
      summary: "Save unfinished work or acknowledge a practice result",
    },
  },
  "/me/mistakes": {
    get: {
      description:
        "The mistakes notebook, newest first, filterable by goal, skill, cause and status, with counts for the filters and shared practice availability. Each entry preserves the original question, answers, context, picture, visual and shared passage or recording. Open mistakes with usable practice material are available as soon as they are saved.",
      operationId: "listCurrentUserMistakes",
      requestParams: { query: mistakeListQuerySchema },
      responses: {
        "200": jsonResponse(mistakeListResponseSchema, "A page of the mistakes notebook"),
        ...authenticatedResourceErrors,
      },
      summary: "List the current learner's mistakes",
    },
  },
  "/me/mistakes/{mistakeId}/answers": {
    post: {
      description:
        "Grades the original question, and fixes the entry if answered right on a later learner-local day than its last miss. Each new submission gets a verdict. The same attempt ID replays its saved verdict. The first answer per mistake per local day counts toward progress.",
      operationId: "createMistakePracticeAnswer",
      requestBody: jsonBody(mistakePracticeAnswerInputSchema),
      requestParams: { path: mistakePathParamsSchema },
      responses: {
        "200": jsonResponse(mistakePracticeFeedbackSchema, "Feedback and where the entry stands"),
        ...authenticatedResourceErrors,
        "422": unprocessableEntityResponse,
      },
      summary: "Answer a mistake practice question",
    },
  },
  "/me/mistakes/{mistakeId}/lesson": {
    post: {
      description:
        "Opens the lesson where the current learner made this mistake, or a teaching lesson on the same skill. Prefers a lesson the learner finished, then one already written. If no accessible lesson exists, creates a lesson for the mistake. Another learner's mistake returns 404.",
      operationId: "openMistakeLesson",
      requestParams: { path: mistakePathParamsSchema },
      responses: {
        "200": jsonResponse(mistakeLessonSchema, "The lesson to open"),
        ...authenticatedResourceErrors,
      },
      summary: "Open a mistake's lesson",
    },
  },
};
