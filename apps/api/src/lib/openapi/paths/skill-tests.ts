import {
  skillTestAnswerSchema,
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
import { studyBlockQuestionSchema } from "../schemas/study-block-question";

export const skillTestPathSchema = z.object({ skillTestId: uuidSchema() });
const requestParams = { path: skillTestPathSchema };
const sitting = "/skill-tests/{skillTestId}";

const questionSchema = studyBlockQuestionSchema
  .omit({
    answered: true,
    capsuleKey: true,
    citation: true,
    drill: true,
    mistakeId: true,
    quoted: true,
  })
  .extend({
    format: studyBlockQuestionSchema.shape.format.meta({
      description:
        "matchPairs is answered with `matches`, numeric with `number`, order with `order` and typed with `text`",
    }),
    key: z.null(),
  })
  .meta({ description: "A test's question, without its answer", id: "SkillTestQuestion" });

const schema = z
  .object({ ...skillTestShape, next: questionSchema.nullable() })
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
        "402": errorResponse("Starting a test comes with Plus. Error code: PLUS_REQUIRED"),
        "409": errorResponse("Already passed, or a retry is not available yet"),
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
      description:
        "Saves the next answer once. A repeated answer returns current progress. A new one that arrives after the time ran out isn't saved: 422.",
      operationId: "answerSkillTest",
      requestBody: jsonBody(skillTestAnswerSchema),
      requestParams,
      responses,
      summary: "Answer a skill test question",
    },
  },
  [`${sitting}/texts`]: {
    post: {
      description:
        "Saves the learner's text, replacing the last save, until `isDone` hands it in. No verdict. Words that arrive after that, or after the time ran out, aren't saved: 422.",
      operationId: "submitSkillTestText",
      requestBody: jsonBody(skillTestTextSchema),
      requestParams,
      responses,
      summary: "Submit a short text",
    },
  },
  [`${sitting}/talks`]: {
    post: {
      description:
        "Hands in the sitting's call once it's over, as our server heard it: the app sends nothing of what was said. No verdict. `stage` stays `speaking` when nothing was said and there's time to call again. It can take a few seconds, while the call's last words come in.",
      operationId: "submitSkillTestTalk",
      requestParams,
      responses,
      summary: "Submit the spoken part",
    },
  },
  [`${sitting}/resumptions`]: {
    post: {
      description:
        "Goes on with a `paused` test: its clock starts again with `secondsLeft`, and the next part comes back. Changes nothing while the clock runs.",
      operationId: "resumeSkillTest",
      requestParams,
      responses,
      summary: "Go on with a skill test",
    },
  },
  [`${sitting}/completions`]: {
    post: {
      description:
        "Grades the text and the talk, then finishes a complete or expired sitting. Repeating the request returns the same result. While another request is grading it, `stage` is still `finish`: read it again.",
      operationId: "finishSkillTest",
      requestParams,
      responses,
      summary: "Finish a skill test",
    },
  },
};
