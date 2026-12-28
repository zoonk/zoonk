import { languageConversationCompletionInputSchema } from "@zoonk/core/language/conversations/conversation-contract";
import { itemAnswerInputSchema } from "@zoonk/core/learner/contract";
import {
  skillTestOptionsSchema,
  skillTestQuerySchema,
  skillTestShape,
  skillTestStartSchema,
  skillTestTextSchema,
} from "@zoonk/core/skill-tests/skill-test-contract";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { contentWritingResponse } from "../schemas/content-writing";
import {
  authenticatedResourceErrors,
  errorResponse,
  jsonBody,
  jsonResponse,
  smallAiHelpRefusalResponses,
  unprocessableEntityResponse,
} from "../schemas/responses";
import { testOutQuestionSchema } from "../schemas/test-out";

export const skillTestPathSchema = z.object({ skillTestId: uuidSchema() });
const requestParams = { path: skillTestPathSchema };
const sitting = "/skill-tests/{skillTestId}";

const schema = z
  .object({ ...skillTestShape, next: testOutQuestionSchema.nullable() })
  .meta({ id: "SkillTest" });

const responses = {
  ...authenticatedResourceErrors,
  "200": jsonResponse(schema, "The learner's sitting"),
  "422": unprocessableEntityResponse,
};

export const skillTestPaths = {
  "/skill-tests": {
    get: {
      description:
        "Find levels by courseId, targetLanguage or a course title query in the learner's language. Exactly one search criterion is required.",
      operationId: "listSkillTests",
      requestParams: { query: skillTestQuerySchema },
      responses: {
        ...authenticatedResourceErrors,
        "200": jsonResponse(
          skillTestOptionsSchema,
          "Available levels and the learner's retry dates",
        ),
      },
      summary: "Find a level to test",
    },
    post: {
      description:
        "Start or resume one independent test. The clock starts once all questions are ready. A language test reserves two call minutes. A pass never skips lessons.",
      operationId: "startSkillTest",
      requestBody: jsonBody(skillTestStartSchema),
      responses: {
        ...responses,
        ...smallAiHelpRefusalResponses,
        "202": contentWritingResponse("Preparing questions before the clock starts"),
        "409": errorResponse("A retry is not available yet"),
        "503": errorResponse("Calls are paused"),
      },
      summary: "Start a skill test",
    },
  },
  [sitting]: {
    get: {
      description:
        "The next task only, or the result once finished. An expired sitting awaits completion.",
      operationId: "getSkillTest",
      requestParams,
      responses: { ...authenticatedResourceErrors, "200": responses["200"] },
      summary: "Get a skill test",
    },
  },
  [`${sitting}/answers`]: {
    post: {
      description: "Saves the next answer once. A repeated answer returns current progress.",
      operationId: "answerSkillTest",
      requestBody: jsonBody(itemAnswerInputSchema),
      requestParams,
      responses,
      summary: "Answer a skill test question",
    },
  },
  [`${sitting}/texts`]: {
    post: {
      description: "Submits the learner's writing once, without a verdict.",
      operationId: "submitSkillTestText",
      requestBody: jsonBody(skillTestTextSchema),
      requestParams,
      responses,
      summary: "Submit a short text",
    },
  },
  [`${sitting}/talks`]: {
    post: {
      description: "Submits the scored call for this sitting without a verdict.",
      operationId: "submitSkillTestTalk",
      requestBody: jsonBody(languageConversationCompletionInputSchema),
      requestParams,
      responses,
      summary: "Submit the spoken part",
    },
  },
  [`${sitting}/completions`]: {
    post: {
      description:
        "Finishes a complete or expired sitting. Repeating the request returns the same result.",
      operationId: "finishSkillTest",
      requestParams,
      responses,
      summary: "Finish a skill test",
    },
  },
};
