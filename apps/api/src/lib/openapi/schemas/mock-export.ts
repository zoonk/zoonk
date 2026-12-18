import { z } from "zod";
import { MOCK_QUESTION_FORMATS } from "./mock-parts";

const sectionsSchema = z.record(z.string(), z.unknown());

const answerSchema = z
  .union([z.boolean(), z.string()])
  .nullable()
  .meta({
    description:
      "A true-or-false answer as a boolean (`scoring.trueFalseLabels` says whether the exam words it as right or wrong); any other answer as its text. Null when left blank",
  });

const exportQuestionSchema = z.object({
  context: z.string().nullable().meta({ description: "The text the question reads before it" }),
  explanation: z.string().nullable(),
  format: z.enum(MOCK_QUESTION_FORMATS),
  hasPicture: z
    .boolean()
    .meta({ description: "Whether its shared text came with a picture this file leaves out" }),
  notSure: z.boolean().meta({ description: "Whether the learner marked the answer as unsure" }),
  number: z.number().int().min(1).meta({ description: "The question's position in its section" }),
  options: z
    .array(z.string())
    .nullable()
    .meta({
      description: "A multiple-choice question's options in the order the mock showed them",
    }),
  outcome: z.enum(["blank", "partial", "right", "wrong"]),
  part: z.string().nullable().meta({ description: "The scored part it counts toward" }),
  points: z.number().meta({ description: "What a right answer earns" }),
  question: z.string(),
  rightAnswer: answerSchema,
  seconds: z.number().int().min(0).meta({ description: "Time spent on it" }),
  section: z.string().nullable(),
  source: z.record(z.string(), z.unknown()).nullable(),
  subject: z.string().nullable(),
  textId: z
    .string()
    .nullable()
    .meta({ description: "The shared passage it reads, listed once in `texts`" }),
  topic: z.string().nullable(),
  wrongPenalty: z
    .number()
    .meta({
      description: "The share of `points` a wrong answer takes away; 0 when it costs nothing",
    }),
  yourAnswer: answerSchema,
});

export const mockExportSchema = z
  .object({
    essays: z
      .array(sectionsSchema)
      .meta({ description: "Each writing task, the learner's text and its grade" }),
    exam: sectionsSchema.meta({
      description: "The exam's name, the mock's number and date, its sections and minutes",
    }),
    mistakeCauses: z
      .array(sectionsSchema)
      .nullable()
      .meta({ description: "Why the misses happened, by count; null until the mock settles" }),
    plan: sectionsSchema
      .nullable()
      .meta({ description: "How the plan changed after it; null until the mock settles" }),
    questions: z.array(exportQuestionSchema).meta({ description: "Every question sat, in order" }),
    result: sectionsSchema
      .nullable()
      .meta({
        description:
          "The score (net, points or an estimated range), how many questions went right, wrong, partly right and blank, the subject that stood out, and right answers among sure and unsure ones",
      }),
    scoring: sectionsSchema.meta({
      description:
        "How the exam scores: method, wrong-answer penalty, scale, pass marks and part minimums",
    }),
    speaking: sectionsSchema.nullable(),
    subjects: z.array(sectionsSchema),
    texts: z
      .array(sectionsSchema)
      .meta({
        description:
          "Shared passages and recordings' transcripts, each once, referenced by a question's `textId`",
      }),
    topics: z.array(sectionsSchema),
    version: z.number().int().meta({ description: "Changes when a field changes meaning" }),
  })
  .meta({ id: "MockExport" });
