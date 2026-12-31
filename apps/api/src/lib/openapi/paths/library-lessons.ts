import {
  answerExplanationInputSchema,
  answerExplanationSchema,
} from "@zoonk/core/lesson-player/answer-explanation-contract";
import { libraryLessonCompletionInputSchema } from "@zoonk/core/lesson-player/completion-input-contract";
import {
  lessonStepCheckInputSchema,
  lessonStepCheckResultSchema,
  libraryLessonCompletionSchema,
  libraryLessonRunSchema,
  libraryLessonStartInputSchema,
} from "@zoonk/core/lesson-player/contract";
import {
  lessonClockInputSchema,
  lessonClockResultSchema,
} from "@zoonk/core/lesson-player/lesson-clock-contract";
import {
  lessonPlaceInputSchema,
  lessonPlaceResultSchema,
} from "@zoonk/core/lesson-player/lesson-place-contract";
import { lessonFitSchema } from "../schemas/lesson-fit";
import {
  libraryLessonProgressSchema,
  playableLibraryLessonResponseSchema,
} from "../schemas/library-lessons";
import { lessonPathParamsSchema } from "../schemas/paths";
import {
  authenticatedErrors,
  authenticatedResourceErrors,
  errorResponse,
  jsonBody,
  jsonResponse,
  notFoundResponse,
  smallAiHelpRefusalResponses,
  tooManyRequestsResponse,
  unprocessableEntityResponse,
  validationErrorResponse,
} from "../schemas/responses";
import { stepPathParamsSchema } from "../schemas/steps";
import { OPTIONAL_AUTHENTICATION_SECURITY } from "../security";

export const libraryLessonPaths = {
  "/library/lessons/{lessonId}": {
    get: {
      description:
        'A Library lesson ready to play: its screens in order (hook, explanations, worked examples, checks, typed and spoken answers, activities, the summary and language exercises) with image URLs. The content includes the answers, so the app can give feedback at once. A language lesson leaves out the kinds of practice the learner\'s plan skips (words, listening, writing or speaking), unless only the summary would be left, so its screens change with the plan. The screens load only with a session, a guest\'s included (POST /guests): without one, a written lesson returns its outline with `status: "sessionRequired"`, so lessons can\'t be scraped. While the content is being written, returns the outline with `status: "notGenerated"`. A private lesson is only visible to its owner.',
      operationId: "getLibraryLesson",
      requestParams: { path: lessonPathParamsSchema },
      responses: {
        "200": jsonResponse(
          playableLibraryLessonResponseSchema,
          "The lesson, or its outline without a session or while it's written",
        ),
        "400": validationErrorResponse,
        "404": notFoundResponse,
      },
      security: OPTIONAL_AUTHENTICATION_SECURITY,
      summary: "Get a Library lesson to play",
    },
  },
  "/library/lessons/{lessonId}/clock": {
    post: {
      description:
        "Pauses focused lesson time on hide, background or exit, and resumes it on return. Initial activation is part of Start. Use the runId and clockId returned by this player's latest lesson start, with a strictly increasing sequence starting at 1 for each visibility change. Retries reuse the same sequence. Replayed or out-of-order transitions, completed runs and clocks replaced by a later start or another block are ignored. No client timestamps or durations are accepted. Standalone lessons use the same clock transitions as session lessons. Completion while paused counts only time already accrued.",
      operationId: "updateLibraryLessonClock",
      requestBody: jsonBody(lessonClockInputSchema),
      requestParams: { path: lessonPathParamsSchema },
      responses: {
        "200": jsonResponse(
          lessonClockResultSchema,
          "updated: applied to this interval; ignored: replayed, stale or no longer active",
        ),
        ...authenticatedResourceErrors,
      },
      summary: "Pause or resume a lesson clock",
    },
  },
  "/library/lessons/{lessonId}/completions": {
    post: {
      description:
        "Finishes a run once every screen that takes an answer was answered or explicitly skipped through `skippedWritingStepIds`, or once \"I know this\" got every check right. Only typed-answer screens can be explicitly skipped, in any lesson: these choices are recorded on the run without calling the grader, adding an answer verdict or changing future runs. A screen the app can't show (a step kind or value newer than the build), sent in `unplayableStepIds` after the learner passed it, isn't needed either and gets no grade, answer or mistake. A speaking screen and a dictation (a listening screen whose sentence is its own answer) are never needed, since the app leaves them out for a learner who can't talk or listen today; an answered one still counts. In a language lesson of a language the learner has a plan for, it accepts any screens their plan could have served, since the app's copy may predate a plan change: a kind of practice (words, listening, writing or speaking) they didn't finish isn't needed, unless only the summary would be left; an answered screen of it still counts. Adds Brain Power, Energy and the day's totals; a replay counts as a review. Repeating it returns the saved result without counting twice. A completion can include a placement offer. On a completed run, sending `dismissPlacementOffer: true` with the same run ID dismisses the offer and returns the completion.",
      operationId: "createLibraryLessonCompletion",
      requestBody: jsonBody(libraryLessonCompletionInputSchema),
      requestParams: { path: lessonPathParamsSchema },
      responses: {
        "200": jsonResponse(
          libraryLessonCompletionSchema,
          "What the run earned and when the lesson comes back",
        ),
        ...authenticatedResourceErrors,
        "422": unprocessableEntityResponse,
      },
      summary: "Finish a Library lesson",
    },
  },
  "/library/lessons/{lessonId}/fit": {
    get: {
      description:
        "Where a public lesson fits, for the end of a guest's lesson: \"Part of Quantum physics\", its chapter and the lesson's place in it, and the course's size. \"Build my plan\" starts that course from `course.startChapterId` (POST /courses/{courseId}/goals), or onboarding with the course's title when the lesson is in no public course. The same for everyone.",
      operationId: "getLibraryLessonFit",
      requestParams: { path: lessonPathParamsSchema },
      responses: {
        "200": jsonResponse(lessonFitSchema, "Where the lesson fits"),
        "400": validationErrorResponse,
        "404": errorResponse("Not a public lesson in a chapter"),
      },
      security: OPTIONAL_AUTHENTICATION_SECURITY,
      summary: "Get where a Library lesson fits",
    },
  },
  "/library/lessons/{lessonId}/place": {
    post: {
      description:
        "Saves the furthest screen and confirmed unscored choices on an unfinished run. Repeated writes merge without moving progress backward. This never grades an answer or finishes a lesson.",
      operationId: "updateLibraryLessonPlace",
      requestBody: jsonBody(lessonPlaceInputSchema),
      requestParams: { path: lessonPathParamsSchema },
      responses: {
        "200": jsonResponse(
          lessonPlaceResultSchema,
          "updated: progress saved; ignored: unchanged or incompatible with the current screens",
        ),
        ...authenticatedResourceErrors,
      },
      summary: "Save a place in a lesson",
    },
  },
  "/library/lessons/{lessonId}/progress": {
    get: {
      description:
        'Whether the learner or guest has started the lesson, for its public page\'s "Continue the lesson" in place of its first question. Starting it (POST /library/lessons/{lessonId}/starts) returns saved answers and the last unfinished `place`, if present. Without a session, nothing is started.',
      operationId: "getLibraryLessonProgress",
      requestParams: { path: lessonPathParamsSchema },
      responses: {
        "200": jsonResponse(libraryLessonProgressSchema, "Whether the lesson is started"),
        "400": validationErrorResponse,
      },
      security: OPTIONAL_AUTHENTICATION_SECURITY,
      summary: "Get whether the learner started a Library lesson",
    },
  },
  "/library/lessons/{lessonId}/starts": {
    post: {
      description:
        "Starts a run of the lesson for the learner or guest. A new lesson counts toward the allowance once; restarting it is free, and a second start within half an hour resumes the same run. Use `place` with `answers` to reopen the furthest screen reached, stopping at any earlier unanswered question. A refused start is `SLOW_DOWN` (429, try again after `Retry-After`) or `USAGE_LIMIT_REACHED` with `details.limit`: 403 asks a guest to sign up, 402 a free learner to subscribe, 429 Plus to come back later. A goal's lesson 1 is `SETUP_REQUIRED` (409) while its onboarding still `required` a question; other lessons stay playable.",
      operationId: "createLibraryLessonStart",
      requestBody: jsonBody(libraryLessonStartInputSchema),
      requestParams: { path: lessonPathParamsSchema },
      responses: {
        "201": jsonResponse(libraryLessonRunSchema, "The run to answer and finish"),
        ...authenticatedErrors,
        "402": errorResponse(
          "The free plan's lessons are used up (`USAGE_LIMIT_REACHED`; Plus has more)",
        ),
        "403": errorResponse("A guest used their lessons; signing up keeps going"),
        "404": notFoundResponse,
        "409": errorResponse(
          "The goal's required question comes before its lesson 1 (`SETUP_REQUIRED`)",
        ),
        "429": tooManyRequestsResponse,
      },
      summary: "Start a Library lesson",
    },
  },
  "/steps/{stepId}/answer-explanations": {
    post: {
      description:
        'Explains why a typed answer to a lesson screen is wrong ("Explain answer"). The explanation is stored by screen and answer, so the next learner who gives the same answer gets it at once.',
      operationId: "createStepAnswerExplanation",
      requestBody: jsonBody(answerExplanationInputSchema),
      requestParams: { path: stepPathParamsSchema },
      responses: {
        "200": jsonResponse(answerExplanationSchema, "The explanation of that answer"),
        ...authenticatedResourceErrors,
        "422": unprocessableEntityResponse,
        ...smallAiHelpRefusalResponses,
      },
      summary: "Explain a typed answer",
    },
  },
  "/steps/{stepId}/checks": {
    post: {
      description:
        "Grades one answer to a lesson screen on the server and records it: the attempt, the review of its skill and, when wrong, an entry in the mistakes notebook. Checks, activities and language exercises are graded by the same code the app runs; typed answers (and the typed fallback of a spoken answer) by the grader. The answer counts toward an open run of the screen's lesson, or stands outside both lessons for a screen of a finished one that opens the run's (`openers`); an answer to a screen that already has a right answer in its progress window, or a miss after three misses there, is graded by code and returned without recording an attempt, mistake or review change. An answer that isn't right to a screen a staff content fix changed after the run started comes back with `checked: false` and records nothing, since the learner may still be looking at the old screen. Reuse `attemptId` to replay a saved verdict, or to resend an answer whose reply was lost: the same attempt is graded once. `ANSWER_PENDING` (503) means that attempt is still being checked; resend it after `Retry-After`. `LESSON_RUN_ENDED` (409) means the run finished.",
      operationId: "createStepCheck",
      requestBody: jsonBody(lessonStepCheckInputSchema),
      requestParams: { path: stepPathParamsSchema },
      responses: {
        "200": jsonResponse(
          lessonStepCheckResultSchema,
          "The verdict, the why and when the idea comes back",
        ),
        ...authenticatedResourceErrors,
        "409": errorResponse("The run already finished"),
        "422": unprocessableEntityResponse,
        "503": errorResponse(
          "The same attempt is still being checked (`ANSWER_PENDING`). Resend it.",
        ),
      },
      summary: "Check an answer to a lesson screen",
    },
  },
};
