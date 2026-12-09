import { speakingPaperViewSchema } from "@zoonk/core/language/exam-speaking/speaking-contract";
import {
  finishLanguageLevelTestInputSchema,
  languageLevelTestViewSchema,
  levelTestAnswerInputSchema,
  startLanguageLevelTestInputSchema,
} from "@zoonk/core/language/level-test/level-test-contract";
import {
  mistakePatternPracticeInputSchema,
  mistakePatternPracticeResultSchema,
  mistakePatternViewSchema,
} from "@zoonk/core/language/patterns/pattern-contract";
import {
  languageProgressViewSchema,
  languageTodayViewSchema,
  languageUnitViewSchema,
  languageUnitsViewSchema,
} from "@zoonk/core/view-models/language/language-view-contract";
import { activityMissionsSchema } from "../schemas/activity";
import {
  goalMistakePatternSchema,
  languageLevelTestGenerationSchema,
  languageLevelTestResultSchema,
  languageLevelTestSpokenResultSchema,
  languageUnitPathParamsSchema,
  languageUnitQuerySchema,
  levelTestSpokenAnswerRequestSchema,
  mistakePatternPathParamsSchema,
} from "../schemas/language";
import { goalPathParamsSchema } from "../schemas/paths";
import {
  conflictResponse,
  jsonResponse,
  notFoundResponse,
  smallAiHelpRefusalResponses,
  unauthorizedResponse,
  unprocessableEntityResponse,
  validationErrorResponse,
} from "../schemas/responses";
import { AUTHENTICATED_SECURITY } from "../security";
import { languageLevelTestOutPaths } from "./language-level-test-outs";

const mistakePatternPracticeResultResponseSchema = mistakePatternPracticeResultSchema
  .extend({ missionMoment: activityMissionsSchema.nullable() })
  .meta({ ...mistakePatternPracticeResultSchema.meta() });

const readErrors = {
  "400": validationErrorResponse,
  "401": unauthorizedResponse,
  "404": notFoundResponse,
  "422": unprocessableEntityResponse,
};

const common = { security: AUTHENTICATED_SECURITY, tags: ["Language"] };

const levelTestPath = "/goals/{goalId}/language-level-test";

const levelTestPaths = {
  [levelTestPath]: {
    get: {
      ...common,
      description:
        "The next step in a language level test. Without an attempt id, reads onboarding progress. A preparing test waits for the shared bank to be written.",
      operationId: "getLanguageLevelTest",
      requestParams: { path: goalPathParamsSchema, query: finishLanguageLevelTestInputSchema },
      responses: {
        "200": jsonResponse(languageLevelTestViewSchema, "The test's next step"),
        ...readErrors,
      },
      summary: "Get the language level test",
    },
  },
  [`${levelTestPath}/attempts`]: {
    post: {
      ...common,
      description:
        "Opens a language level test and schedules missing questions. An attempt already open is returned with its saved progress.",
      operationId: "startLanguageLevelTest",
      requestBody: {
        content: { "application/json": { schema: startLanguageLevelTestInputSchema } },
        required: true,
      },
      requestParams: { path: goalPathParamsSchema },
      responses: {
        "200": jsonResponse(languageLevelTestViewSchema, "The open test"),
        ...readErrors,
      },
      summary: "Open a language level test",
    },
  },
  [`${levelTestPath}/generations`]: {
    post: {
      ...common,
      description:
        "Starts writing the language pair's level test questions in a workflow when nothing is writing them yet, such as after the run started with the goal failed. Call it from the learner's own action (starting the test, trying again), never when the test is shown. A run already writing them is joined; `ready` when they're written.",
      operationId: "createLanguageLevelTestGeneration",
      requestParams: { path: goalPathParamsSchema },
      responses: {
        "200": jsonResponse(languageLevelTestGenerationSchema, "The questions are written"),
        "202": jsonResponse(languageLevelTestGenerationSchema, "The questions are being written"),
        ...readErrors,
      },
      summary: "Start writing the level test's questions",
    },
  },
  [`${levelTestPath}/answers`]: {
    post: {
      ...common,
      description:
        "Answers the test's current question. Set audioDeferred on a listening question to finish without scoring it. `answerIndex` null means \"I don't know\". An answer to any other question, such as one sent twice or one the test no longer asks, saves nothing and returns the test as it is now.",
      operationId: "answerLanguageLevelTest",
      requestBody: {
        content: { "application/json": { schema: levelTestAnswerInputSchema } },
        required: true,
      },
      requestParams: { path: goalPathParamsSchema },
      responses: {
        "200": jsonResponse(languageLevelTestViewSchema, "What comes next"),
        "409": conflictResponse,
        ...readErrors,
      },
      summary: "Answer a level test question",
    },
  },
  [`${levelTestPath}/completions`]: {
    post: {
      ...common,
      description:
        "Records the assessed skill ranges and applies any confirmed lesson skips. Without an attempt id, finishes the onboarding test.",
      operationId: "finishLanguageLevelTest",
      requestBody: {
        content: { "application/json": { schema: finishLanguageLevelTestInputSchema } },
      },
      requestParams: { path: goalPathParamsSchema },
      responses: {
        "200": jsonResponse(languageLevelTestResultSchema, "The levels by skill"),
        "409": conflictResponse,
        ...readErrors,
      },
      summary: "Finish the language level test",
    },
  },
  [`${levelTestPath}/spoken-answers`]: {
    post: {
      ...common,
      deprecated: true,
      description: "Retired operation for recordings from older versions of the level test.",
      operationId: "answerLanguageLevelTestOutLoud",
      requestBody: {
        content: { "multipart/form-data": { schema: levelTestSpokenAnswerRequestSchema } },
        required: true,
      },
      requestParams: { path: goalPathParamsSchema },
      responses: {
        "200": jsonResponse(
          languageLevelTestSpokenResultSchema,
          "What we heard and what comes next",
        ),
        "409": conflictResponse,
        ...smallAiHelpRefusalResponses,
        ...readErrors,
      },
      summary: "Say the level test's sentence",
    },
  },
};

export const languageGoalPaths = {
  "/goals/{goalId}/alphabet-skips": {
    post: {
      ...common,
      description:
        "The learner already reads the script of a language goal whose script isn't Latin: their sessions stop opening with its alphabet lesson, starting with today's if it hasn't begun. The lesson stays open as practice. Skipping again changes nothing.",
      operationId: "skipAlphabetIntro",
      requestParams: { path: goalPathParamsSchema },
      responses: { "204": { description: "Skipped" }, ...readErrors },
      summary: "Skip the alphabet intro",
    },
  },
  "/goals/{goalId}/language-progress": {
    get: {
      ...common,
      description:
        "A language goal's Progress: each skill's CEFR level with how it moved since the level test, the target level, \"I can\" checks from the units, and the last four weeks in words, minutes spoken and conversations. `NOT_LANGUAGE` for other goals.",
      operationId: "getLanguageProgress",
      requestParams: { path: goalPathParamsSchema },
      responses: {
        "200": jsonResponse(languageProgressViewSchema, "The goal's language progress"),
        ...readErrors,
      },
      summary: "Get a language goal's progress",
    },
  },
  "/goals/{goalId}/language-today": {
    get: {
      ...common,
      description:
        "What Today adds for a language goal: the level across skills with the target (shown instead of preparation), the mispronounced words due to be said again, and the speaking tasks of the exam the goal names in its language, if any.",
      operationId: "getLanguageToday",
      requestParams: { path: goalPathParamsSchema },
      responses: {
        "200": jsonResponse(languageTodayViewSchema, "Today's language cards"),
        ...readErrors,
      },
      summary: "Get Today's language cards",
    },
  },
  "/goals/{goalId}/language-units": {
    get: {
      ...common,
      description:
        "A language goal's units in teaching order, each a real situation with its own page: lessons done and whether the learner can already do it.",
      operationId: "getLanguageUnits",
      requestParams: { path: goalPathParamsSchema },
      responses: {
        "200": jsonResponse(languageUnitsViewSchema, "The goal's units"),
        ...readErrors,
      },
      summary: "List a language goal's units",
    },
  },
  "/goals/{goalId}/mistake-pattern": {
    get: {
      ...common,
      description:
        "The pattern the mistakes notebook offers beside a goal's mistakes: a language goal's pattern noticed in recent mistakes, not practiced or dismissed yet, or null for any other goal.",
      operationId: "getGoalMistakePattern",
      requestParams: { path: goalPathParamsSchema },
      responses: {
        "200": jsonResponse(goalMistakePatternSchema, "The notebook's pattern"),
        ...readErrors,
      },
      summary: "Get the notebook's mistake pattern",
    },
  },
  "/goals/{goalId}/speaking-paper": {
    get: {
      ...common,
      description:
        "A language goal's speaking practice: the speaking paper of the exam it names in its language (DELE, DELF or DALF, Goethe-Zertifikat, Cambridge English), its tasks with the criteria each is rated on, and the learner's last try at each. Each task is practiced as a call (POST /v1/language-conversations with `examSpeaking`), which needs Plus while calls aren't paused (`access`). `NOT_LANGUAGE` for other goals, whose exam page has their speaking paper; 404 when it names none of them for its language.",
      operationId: "getSpeakingPaper",
      requestParams: { path: goalPathParamsSchema },
      responses: {
        "200": jsonResponse(speakingPaperViewSchema, "The goal's speaking paper"),
        ...readErrors,
      },
      summary: "Get a language goal's speaking practice",
    },
  },
  ...levelTestPaths,
  ...languageLevelTestOutPaths,
  "/language-units/{chapterId}": {
    get: {
      ...common,
      description:
        'A language unit: its "I can" checks and lessons, the grammar tips pinned from its lessons, its words, the learner\'s open mistakes on it by skill, and the conversation to practice.',
      operationId: "getLanguageUnit",
      requestParams: { path: languageUnitPathParamsSchema, query: languageUnitQuerySchema },
      responses: { "200": jsonResponse(languageUnitViewSchema, "The unit"), ...readErrors },
      summary: "Get a language unit",
    },
  },
  "/mistake-patterns/{patternId}": {
    get: {
      ...common,
      description:
        "A pattern noticed in the learner's recent language mistakes: the rule, the mistakes that show it and a three-minute drill, or the note that they were only typos.",
      operationId: "getMistakePattern",
      requestParams: { path: mistakePatternPathParamsSchema },
      responses: { "200": jsonResponse(mistakePatternViewSchema, "The pattern"), ...readErrors },
      summary: "Get a mistake pattern",
    },
  },
  "/mistake-patterns/{patternId}/dismissals": {
    post: {
      ...common,
      description:
        "Stops offering a pattern without practicing it: a rule pattern on Today and its unit, or the note on the unit and in the mistakes notebook that recent mistakes were only typos (Today never offers that note). Dismissing it again changes nothing.",
      operationId: "dismissMistakePattern",
      requestParams: { path: mistakePatternPathParamsSchema },
      responses: { "204": { description: "Dismissed" }, ...readErrors },
      summary: "Dismiss a mistake pattern",
    },
  },
  "/mistake-patterns/{patternId}/practices": {
    post: {
      ...common,
      description:
        "Finishes the pattern's drill with the option chosen for each question: pays Brain Power like any practice and counts toward today.",
      operationId: "practiceMistakePattern",
      requestBody: {
        content: { "application/json": { schema: mistakePatternPracticeInputSchema } },
        required: true,
      },
      requestParams: { path: mistakePatternPathParamsSchema },
      responses: {
        "200": jsonResponse(mistakePatternPracticeResultResponseSchema, "The drill's result"),
        ...readErrors,
      },
      summary: "Practice a mistake pattern",
    },
  },
};
