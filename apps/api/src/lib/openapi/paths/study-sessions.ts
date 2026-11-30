import { studyBlockSchema } from "@zoonk/core/sessions/block-view-contract";
import { studyBlockCompletionSchema } from "@zoonk/core/sessions/completion-contract";
import {
  studyAnswerInputSchema,
  studyBlockStartInputSchema,
  studySessionTimeZoneInputSchema,
} from "@zoonk/core/sessions/contract";
import {
  openStudyBlockInputSchema,
  studyBlockOpeningSchema,
} from "@zoonk/core/sessions/open-block-contract";
import { studyClientFeaturesParams } from "../../study-client-features";
import { studySessionErrorCodes } from "../../study-session-errors";
import { preparingMockResponseSchema } from "../schemas/mocks";
import { openStudyDayBodySchema, openedStudyDayResponseSchema } from "../schemas/open-study-day";
import {
  goalPathParamsSchema,
  studyBlockPathParamsSchema,
  studySessionPathParamsSchema,
} from "../schemas/paths";
import {
  conflictResponse,
  forbiddenResponse,
  jsonResponse,
  notFoundResponse,
  unauthorizedResponse,
  unprocessableEntityResponse,
  validationErrorResponse,
} from "../schemas/responses";
import { studySessionSummaryResponseSchema } from "../schemas/study-session-results";
import {
  startedStudyBlockResponseSchema,
  studyAnswerFeedbackResponseSchema,
  studyBlockDetailResponseSchema,
  studySessionResponseSchema,
} from "../schemas/study-sessions";
import { weeklyChallengeResponseSchema } from "../schemas/weekly-challenge";
import { AUTHENTICATED_SECURITY } from "../security";

const TAGS = ["Study sessions"];

const readErrors = {
  "400": validationErrorResponse,
  "401": unauthorizedResponse,
  "404": notFoundResponse,
} as const;

const timeZoneBody = {
  content: { "application/json": { schema: studySessionTimeZoneInputSchema } },
  required: true,
} as const;

const sessionWriteParams = {
  path: studySessionPathParamsSchema,
  ...studyClientFeaturesParams,
} as const;

const sessionReadParams = {
  path: studySessionPathParamsSchema,
  query: studySessionTimeZoneInputSchema,
  ...studyClientFeaturesParams,
} as const;

const sessionSummaryResponse = jsonResponse(studySessionSummaryResponseSchema, "Session changes");

export const studySessionPaths = {
  "/goals/{goalId}/study-sessions": {
    post: {
      description:
        "Opens the goal and local day the learner saw, saving the selected plan and one real session atomically. Existing days retain their authoritative blocks and IDs. A logical target resolves only to that same work; changed or removed work is never substituted. A startable target then opens as `POST /v1/study-block-openings` opens it (`opening`): follow `opening` and ask for nothing else. The day itself starts no AI work; a target that starts prepares the session's next lessons, as any block start does.",
      operationId: "openStudyDay",
      requestBody: {
        content: { "application/json": { schema: openStudyDayBodySchema } },
        required: true,
      },
      requestParams: { path: goalPathParamsSchema, ...studyClientFeaturesParams },
      responses: {
        "200": jsonResponse(openedStudyDayResponseSchema, "The existing authoritative day"),
        "201": jsonResponse(openedStudyDayResponseSchema, "The newly opened day"),
        ...readErrors,
        "409": {
          ...conflictResponse,
          description:
            "The day is empty (NOTHING_TO_OPEN), the goal is inactive (GOAL_NOT_ACTIVE), the plan is not ready (PLAN_NOT_READY), or an input race requires one separate-request retry (STUDY_DAY_RETRYABLE). Empty and retryable outcomes retain goalId and localDate in error details. Never retry by rebuilding within the same request.",
        },
      },
      security: AUTHENTICATED_SECURITY,
      summary: "Open a study day",
      tags: TAGS,
    },
  },
  "/goals/{goalId}/weekly-challenge": {
    get: {
      description:
        "The goal's next weekly checkpoint, the Big Challenge: its date, what it asks (an exam's mock conditions, or ten mixed questions on the week's skills), its Brain Power and the checklist to rehearse exam day. An exam's mock needs Plus: `access` says so instead of hiding it.",
      operationId: "getWeeklyChallenge",
      requestParams: { path: goalPathParamsSchema, query: studySessionTimeZoneInputSchema },
      responses: {
        "200": jsonResponse(weeklyChallengeResponseSchema, "The next weekly checkpoint"),
        ...readErrors,
      },
      security: AUTHENTICATED_SECURITY,
      summary: "Get a goal's weekly challenge",
      tags: TAGS,
    },
  },
  "/study-block-openings": {
    post: {
      description:
        "Opens a study block the learner chose in a saved session and says which screen shows it: Continue (`next`), a tap on a block (`block`), or a mission card or buddy answer's link (`mission`). The server applies every rule of opening: a lesson that's written starts and opens in the player; one that isn't written opens nothing until the learner asks for it (`unwrittenLesson`); a step whose lesson was deleted returns to Today (`today`) and asks for the goal plan's lessons when there is a plan; review and practice start and open the session; an essay starts; a waiting language checkpoint opens its call, another challenge its intro; an active challenge resumes; a finished step opens the session; earlier work, and a step left unstarted on a day that's over, goes back to Today; Continue never begins a mock the learner didn't see, and a mission opens only a block of today still free to start (`changed`). A start prepares the session's next lessons on the server; ask for nothing after it.",
      operationId: "openStudyBlock",
      requestBody: {
        content: { "application/json": { schema: openStudyBlockInputSchema } },
        required: true,
      },
      requestParams: studyClientFeaturesParams,
      responses: {
        "200": jsonResponse(studyBlockOpeningSchema, "Where the block opens"),
        ...readErrors,
        "409": {
          ...conflictResponse,
          description: `The goal is paused or finished (${studySessionErrorCodes.goalNotActive}), or the plan changed while the day opened (${studySessionErrorCodes.retryable}): try once more in a request of its own.`,
        },
      },
      security: AUTHENTICATED_SECURITY,
      summary: "Open a study block",
      tags: TAGS,
    },
  },
  "/study-sessions/{sessionId}": {
    get: {
      description: "One of the learner's study sessions with its blocks, missions and progress.",
      operationId: "getStudySession",
      requestParams: sessionReadParams,
      responses: { "200": jsonResponse(studySessionResponseSchema, "The session"), ...readErrors },
      security: AUTHENTICATED_SECURITY,
      summary: "Get a study session",
      tags: TAGS,
    },
  },
  "/study-sessions/{sessionId}/blocks/{blockId}": {
    get: {
      description:
        "A question block's questions without their answers: capsules with the learner's last answer (the time machine), mistake drills, practice and checkpoint questions, and which were answered already. Checkpoints have no hints.",
      operationId: "getStudyBlock",
      requestParams: { path: studyBlockPathParamsSchema },
      responses: {
        "200": jsonResponse(studyBlockDetailResponseSchema, "The block and its questions"),
        ...readErrors,
      },
      security: AUTHENTICATED_SECURITY,
      summary: "Get a study block",
      tags: TAGS,
    },
  },
  "/study-sessions/{sessionId}/blocks/{blockId}/answers": {
    post: {
      description: `Grades one answer and records it as learning (memory, mistakes notebook, fixes). A checkpoint says right or wrong without the answer until it ends.`,
      operationId: "createStudyAnswer",
      requestBody: {
        content: { "application/json": { schema: studyAnswerInputSchema } },
        required: true,
      },
      requestParams: { path: studyBlockPathParamsSchema },
      responses: {
        "200": jsonResponse(
          studyAnswerFeedbackResponseSchema,
          "Feedback, Hyperdrive and a pause suggestion",
        ),
        ...readErrors,
        "409": {
          ...conflictResponse,
          description: `Already answered or block not started. Error codes: ${studySessionErrorCodes.alreadyAnswered}, ${studySessionErrorCodes.blockNotActive}.`,
        },
        "422": {
          ...unprocessableEntityResponse,
          description: `The question isn't in the block. Error code: ${studySessionErrorCodes.invalidItem}.`,
        },
      },
      security: AUTHENTICATED_SECURITY,
      summary: "Answer a study question",
      tags: TAGS,
    },
  },
  "/study-sessions/{sessionId}/blocks/{blockId}/completions": {
    post: {
      description:
        "Finishes a block and returns its completion moment: Brain Power (with the full 50-point bonus for finishing every offered mission when it just paid), the session bar, achievable missions, a checkpoint's result with each right answer and why, when a lesson comes back, and milestones earned. One, two or three offered missions earn the same completion bonus; zero missions earn none. Learn blocks finish once their lesson was finished in the lesson player. Finishing a finished block again (a retry after a lost response) returns its moment again, paying nothing twice. A mind map review credits focus time and no Brain Power. Without the map-review feature token, a map block is skipped without credit.",
      operationId: "createStudyBlockCompletion",
      requestBody: timeZoneBody,
      requestParams: { path: studyBlockPathParamsSchema, ...studyClientFeaturesParams },
      responses: {
        "200": jsonResponse(studyBlockCompletionSchema, "The block's completion moment"),
        ...readErrors,
        "409": {
          ...conflictResponse,
          description: `Skipped, or finished by another request at the same moment, or the lesson isn't finished yet. Error codes: ${studySessionErrorCodes.blockFinished}, ${studySessionErrorCodes.lessonNotFinished}.`,
        },
        "422": {
          ...unprocessableEntityResponse,
          description: `Nothing answered yet, or a checkpoint with unanswered questions (a boss finishes once its duel is decided: its right answers reach its pass mark, or its misses leave too few questions to reach it, the rest unasked). Error codes: ${studySessionErrorCodes.noAnswers}, ${studySessionErrorCodes.unanswered}.`,
        },
      },
      security: AUTHENTICATED_SECURITY,
      summary: "Finish a study block",
      tags: TAGS,
    },
  },
  "/study-sessions/{sessionId}/blocks/{blockId}/starts": {
    post: {
      description:
        "Starts or resumes a block. A phase challenge waits for earlier lessons in the same session to be completed or skipped, as its `waitReason` says. Other blocks can open in any order, including lessons, review, practice, weekly challenges and mocks. The session's first start records where the learner stands, so its end can say what changed. Starting a mind map review with the map-review feature token freezes its deck. Other starts prepare the session's next lessons on the server.",
      operationId: "createStudyBlockStart",
      requestBody: {
        content: { "application/json": { schema: studyBlockStartInputSchema } },
        required: true,
      },
      requestParams: { path: studyBlockPathParamsSchema, ...studyClientFeaturesParams },
      responses: {
        "200": jsonResponse(startedStudyBlockResponseSchema, "The started block"),
        "202": jsonResponse(
          preparingMockResponseSchema,
          "The scheduled mock needs questions before it can start",
        ),
        ...readErrors,
        "403": forbiddenResponse,
        "409": {
          ...conflictResponse,
          description: `The block is finished (error code ${studySessionErrorCodes.blockFinished}), a phase challenge waits for earlier work in the same session (error code ${studySessionErrorCodes.earlierFirst}, with details.reason \`lessons\` or \`challenge\`; complete or skip that work, then start again), or a non-mock challenge needs questions (error code ${studySessionErrorCodes.questionsNeeded}: POST /challenges/{planItemId}/generations, follow the run until it ends, then start it again with \`afterWriting\`). A written test requiring an exam choice answers \`EXAM_CHOICE_REQUIRED\` with \`details.choiceGroups\`.`,
        },
      },
      security: AUTHENTICATED_SECURITY,
      summary: "Start a study block",
      tags: TAGS,
    },
  },
  "/study-sessions/{sessionId}/catch-up-blocks": {
    post: {
      description:
        "Adds the lessons earlier days left that the day's normal time didn't fit (`catchUp.later` on the session) to the end of today's session, in plan order, so the learner is back on pace once they're done. Without it they come first on the next days. A finished day opens again. Only while the day offers it (`catchUp.later.offered`).",
      operationId: "createStudyCatchUpBlocks",
      requestBody: timeZoneBody,
      requestParams: { path: studySessionPathParamsSchema },
      responses: {
        "200": jsonResponse(studySessionResponseSchema, "The session with the lessons added"),
        ...readErrors,
        "422": {
          ...unprocessableEntityResponse,
          description: `Nothing to add to today: no lessons left to catch up on, or the day doesn't offer them (\`catchUp.later.offered\` is false or \`catchUp\` is null). Error code: ${studySessionErrorCodes.nothingToCatchUp}.`,
        },
      },
      security: AUTHENTICATED_SECURITY,
      summary: "Catch up today",
      tags: TAGS,
    },
  },
  "/study-sessions/{sessionId}/extra-blocks": {
    post: {
      description:
        "After the work on an exam eve is done, the map-review feature token can add and start the offered mind map review once per session. On a scheduled mock day, the ordinary offer adds the first of up to three upcoming lessons without changing the mock. After other sessions, or on a day the plan gives no time: the plan's next lessons, about ten minutes of them (`extraTime.lessons` lists them beforehand), studied a day early. With every lesson done, a bonus block of mixed practice instead, again with each call, with capped Brain Power.",
      operationId: "createStudyExtraBlock",
      requestBody: timeZoneBody,
      requestParams: sessionWriteParams,
      responses: {
        "201": jsonResponse(studyBlockSchema, "The first block added, where the learner goes on"),
        ...readErrors,
        "409": {
          ...conflictResponse,
          description: `Not available now; details.reason says why. \`dayOver\` means the session's day is over (a screen left open past midnight): go to Today, where the learner can add time to today. Error code: ${studySessionErrorCodes.extraTimeUnavailable}.`,
        },
        "422": {
          ...unprocessableEntityResponse,
          description: `Nothing more to practice today. Error code: ${studySessionErrorCodes.nothingToPractice}.`,
        },
      },
      security: AUTHENTICATED_SECURITY,
      summary: "Keep learning",
      tags: TAGS,
    },
  },
  "/study-sessions/{sessionId}/stops": {
    post: {
      description:
        '"Stop for today": what was done counts (a partial day is a day studied) and the summary of what changed so far comes back. Nothing is skipped: the rest of the session stays as it is, so it can be picked up later the same day (`finished` stays true after the first finish; otherwise it is false until every block is done). The first stop prepares what comes next on the server; ask for nothing after it.',
      operationId: "createStudySessionStop",
      requestBody: timeZoneBody,
      requestParams: sessionWriteParams,
      responses: { "200": sessionSummaryResponse, ...readErrors },
      security: AUTHENTICATED_SECURITY,
      summary: "Stop for today",
      tags: TAGS,
    },
  },
  "/study-sessions/{sessionId}/summary": {
    get: {
      description:
        "What changed in the session: time, questions and accuracy, the best streak, Brain Power, the best Hyperdrive, Energy, belt stripes, preparation, skills that moved and new cards, mistakes saved, when things come back, capsules sealed, what the buddy ate, tomorrow's lesson and at most one ceremony. A completed session's summary stays as the session ended, whatever is played later.",
      operationId: "getStudySessionSummary",
      requestParams: sessionReadParams,
      responses: { "200": sessionSummaryResponse, ...readErrors },
      security: AUTHENTICATED_SECURITY,
      summary: "Get a study session's summary",
      tags: TAGS,
    },
  },
};
