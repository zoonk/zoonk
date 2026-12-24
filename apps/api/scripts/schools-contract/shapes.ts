import { libraryLessonRunSchema } from "@zoonk/core/lesson-player/contract";
import { type ShapeName } from "@zoonk/core/schools/access/shaped";
import { z } from "zod";
import {
  questionEntrySchema,
  questionImageSchema,
  questionSelectSchema,
  questionUnitSchema,
  questionVisualSchema,
} from "../../src/lib/openapi/schemas/common";
import { itemSetSchema } from "../../src/lib/openapi/schemas/item-set";
import { playableLessonSchema } from "../../src/lib/openapi/schemas/library-lessons";
import { studyAnswerFeedbackResponseSchema } from "../../src/lib/openapi/schemas/study-sessions";

const supportShape = {
  context: z.string().nullable(),
  image: questionImageSchema,
  visual: questionVisualSchema,
};

/** A question as its student sees it, with nothing that gives the answer away. */
const shownQuestionSchema = z.object({
  ...supportShape,
  citation: z.string().nullable(),
  entry: questionEntrySchema.nullable(),
  format: z.enum([
    "essay",
    "matchPairs",
    "multipleChoice",
    "numeric",
    "order",
    "spoken",
    "trueFalse",
    "typed",
  ]),
  key: z.array(z.int()).nullable(),
  left: z.array(z.string()).nullable(),
  options: z.array(z.string()).nullable(),
  points: z.number(),
  question: z.string(),
  questionId: z.string(),
  right: z.array(z.string()).nullable(),
  select: questionSelectSchema.nullable(),
  set: itemSetSchema.nullable(),
  skillId: z.string().nullable(),
  unit: questionUnitSchema,
});

/** On a class's board, for anyone in the room. */
const roomQuestionViewSchema = z.object({
  ...supportShape,
  id: z.string(),
  isTrueFalse: z.boolean(),
  language: z.string(),
  options: z
    .array(z.string())
    .nullable()
    .meta({ description: "Null for true or false, whose words are the app's" }),
  question: z.string(),
});

const testAnswerSchema = z.union([
  z.object({ selectedIndex: z.int() }),
  z.object({ number: z.number() }),
  z.object({ text: z.string() }),
]);

/** The whole shape of what core passes on as it is, by the name it gives it. */
export const SCHOOL_SHAPES: Record<ShapeName, z.ZodType> = {
  GivenLessonRun: libraryLessonRunSchema.pick({
    answers: true,
    optionalStepIds: true,
    place: true,
    replay: true,
    runId: true,
    startedAt: true,
  }),
  PlayableLesson: playableLessonSchema,
  PracticeFeedback: studyAnswerFeedbackResponseSchema,
  PracticeQuestion: shownQuestionSchema.extend({
    answered: z.object({ isCorrect: z.boolean() }).nullable(),
  }),
  QuestionSupport: z.object(supportShape),
  RoomQuestion: roomQuestionViewSchema.extend({
    level: z.number(),
    reason: z.string().nullable(),
    right: z.int().meta({ description: "The place of the right choice in `options`" }),
  }),
  RoomQuestionView: roomQuestionViewSchema,
  ShownQuestion: shownQuestionSchema,
  TestQuestion: shownQuestionSchema.extend({
    own: testAnswerSchema
      .nullable()
      .meta({ description: "What they said so far. Never whether it was right" }),
    saidAt: z.iso
      .datetime()
      .nullable()
      .meta({ description: "When they said it, by the server's clock" }),
  }),
};
