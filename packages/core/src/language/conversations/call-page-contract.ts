import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { practiceCallSchema } from "../../view-models/language/language-view-contract";
import { speakingTaskPreviewSchema } from "../exam-speaking/speaking-contract";
import { languageConversationIntroSchema } from "./checkpoint-call-contract";
import { speakingMockExamSchema } from "./conversation-contract";

const MAX_SITUATION_LENGTH = 240;
const MAX_TASK_KEY_LENGTH = 10;
export const callSourceSchema = z
  .object({
    blockId: uuidSchema().optional(),
    chapterId: uuidSchema().optional(),
    goalId: uuidSchema().optional(),
    kind: z.enum(["practice", "personal", "speakingMock", "examSpeaking", "checkpoint"]),
    scenarioId: uuidSchema().optional(),
    task: z.string().min(1).max(MAX_TASK_KEY_LENGTH).optional(),
  })
  .strict();
export type CallSource = z.infer<typeof callSourceSchema>;
export const callPreparationSchema = callSourceSchema
  .extend({ situation: z.string().trim().min(1).max(MAX_SITUATION_LENGTH).optional() })
  .meta({ id: "CallPreparation" });
export type CallPreparation = z.infer<typeof callPreparationSchema>;

export const callPageSchema = z
  .object({
    activity: z
      .string()
      .optional()
      .meta({ deprecated: true, description: "The exam task's activity. Read `speakingTask`" }),
    call: practiceCallSchema,
    conversationId: uuidSchema().nullable(),
    intro: languageConversationIntroSchema.nullable(),
    mock: speakingMockExamSchema
      .nullable()
      .meta({ description: "The exam a speaking mock is for; null for any other call" }),
    plusRequired: z.boolean(),
    previewId: uuidSchema()
      .nullable()
      .meta({ description: "Identity of the saved unit scenario at preview time" }),
    speakingTask: speakingTaskPreviewSchema
      .nullable()
      .meta({ description: "The exam task the call practices; null for any other call" }),
    title: z.string(),
    topics: z
      .array(z.string())
      .meta({
        deprecated: true,
        description:
          "A unit's objectives, or the exam task's or the mock's name. Read `speakingTask` or `mock`",
      }),
  })
  .meta({ id: "CallPage" });
export type CallPage = z.infer<typeof callPageSchema>;

const unitCallSchema = z
  .object({
    chapterId: uuidSchema(),
    character: z.string().nullable(),
    role: z.string().nullable(),
    situation: z.string().nullable(),
    title: z.string(),
  })
  .meta({ id: "UnitCall" });
export type UnitCall = z.infer<typeof unitCallSchema>;
const personalCallSchema = z
  .object({ scenarioId: uuidSchema(), title: z.string() })
  .meta({ id: "PersonalCall" });
export const unitCallsSchema = z
  .object({
    call: practiceCallSchema,
    current: unitCallSchema.nullable(),
    earlier: z.array(unitCallSchema),
    finished: z
      .int()
      .nonnegative()
      .meta({ description: "How many finished calls the goal's history lists" }),
    goalId: uuidSchema(),
    hasPaper: z.boolean(),
    mock: speakingMockExamSchema.nullable(),
    personal: personalCallSchema.nullable(),
  })
  .meta({ id: "UnitCalls" });
export type UnitCalls = z.infer<typeof unitCallsSchema>;
export const callHistoryQuerySchema = z.object({ cursor: uuidSchema().optional() });
const pastCallSchema = z
  .object({
    activity: z
      .string()
      .nullable()
      .meta({ description: "An exam task's activity to localize, whose official name is `title`" }),
    atLevel: z.int().nullable(),
    bandHigh: z.number().nullable(),
    bandLow: z.number().nullable(),
    character: z.string(),
    conversationId: uuidSchema(),
    endedAt: z.iso.datetime(),
    level: z.string(),
    rated: z.int().nullable(),
    title: z.string(),
  })
  .meta({ id: "PastCall" });
export type PastCall = z.infer<typeof pastCallSchema>;
export const callHistorySchema = z
  .object({ items: z.array(pastCallSchema), nextCursor: uuidSchema().nullable() })
  .meta({ id: "CallHistory" });
export type CallHistory = z.infer<typeof callHistorySchema>;
