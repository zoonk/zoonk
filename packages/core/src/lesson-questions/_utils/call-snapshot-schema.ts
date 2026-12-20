import "server-only";
import { z } from "zod";
import { callFeedbackSchema } from "../../language/conversations/call-feedback-contract";

const rangeSchema = z.object({ high: z.number(), low: z.number() });

const mockCriterionSchema = z.object({
  estimate: rangeSchema,
  evidence: z.string(),
  name: z.string(),
  tip: z.string(),
});

const speakingMockReviewSchema = z.object({
  criteria: z.array(mockCriterionSchema),
  exam: z.string(),
  focus: z.string(),
  kind: z.literal("speakingMock"),
  overall: rangeSchema,
  scale: z.object({ max: z.number(), min: z.number() }),
});

const scaleEstimateSchema = rangeSchema.extend({
  display: z.enum(["band", "points"]),
  max: z.number(),
});

const letterEstimateSchema = z.object({
  display: z.literal("letter"),
  high: z.string(),
  low: z.string(),
});

const taskCriterionSchema = z.object({
  estimate: z.union([scaleEstimateSchema, letterEstimateSchema]),
  evidence: z.string(),
  name: z.string(),
  standing: z.enum(["at", "below", "near"]),
  tip: z.string(),
});

const examTaskReviewSchema = z.object({
  brief: z.boolean(),
  criteria: z.array(taskCriterionSchema),
  focus: z.string(),
  heard: z.boolean(),
  kind: z.literal("examSpeaking"),
});

const reviewSchema = z.discriminatedUnion("kind", [
  callFeedbackSchema,
  speakingMockReviewSchema,
  examTaskReviewSchema,
]);

const cardTableSchema = z.object({
  columns: z.array(z.string()),
  rows: z.array(z.array(z.string())),
  title: z.string(),
});

const examTaskSchema = z.object({
  card: z.object({
    instructions: z.array(z.string()),
    photos: z.array(z.string()),
    prompts: z.array(z.string()),
    summary: z.string(),
    table: cardTableSchema.nullable(),
    text: z.object({ body: z.string(), title: z.string() }).nullable(),
  }),
  exam: z.string(),
  level: z.string(),
  task: z.object({
    brief: z.string().nullable(),
    name: z.string(),
    role: z.enum(["examiner", "partner"]),
  }),
});

const objectiveSchema = z.object({ description: z.string(), label: z.string(), met: z.boolean() });

const resultSchema = z.object({
  brainPower: z.number(),
  challenge: z.enum(["boss", "finalBoss", "weekly"]).nullable(),
});

export const callScopeSnapshotSchema = z.object({
  call: z.object({
    kind: z.enum(["checkpoint", "examSpeaking", "practice", "speakingMock"]),
    level: z.string(),
    minutes: z.number(),
    spokenSeconds: z.number(),
    targetLanguage: z.string(),
    targetRegion: z.string().nullable(),
    title: z.string(),
    unit: z.string().nullable(),
  }),
  examTask: examTaskSchema.nullable(),
  language: z.string(),
  objectives: z.array(objectiveSchema).optional(),
  result: resultSchema.nullable(),
  review: reviewSchema.nullable(),
  scenario: z.object({
    character: z.object({ name: z.string(), place: z.string(), role: z.string() }),
    hints: z.array(z.string()),
    openingLine: z.string(),
    situation: z.string(),
  }),
  scope: z.object({ kind: z.literal("call") }),
  version: z.literal(1),
});
