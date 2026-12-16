import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { practiceCallSchema } from "../../view-models/language/language-view-contract";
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
      .meta({
        description:
          "Speaking task activity to localize, with the official name in topics as a fallback",
      }),
    call: practiceCallSchema,
    conversationId: uuidSchema().nullable(),
    intro: languageConversationIntroSchema.nullable(),
    plusRequired: z.boolean(),
    previewId: uuidSchema()
      .nullable()
      .meta({ description: "Identity of the saved unit scenario at preview time" }),
    title: z.string(),
    topics: z.array(z.string()),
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
const callTimeSchema = z
  .object({
    limit: z.int().positive(),
    period: z.enum(["day", "rolling30Days"]),
    resetsAt: z.iso.datetime().nullable(),
    seconds: z.int().nonnegative(),
  })
  .meta({ id: "CallTime" });
export type CallTime = z.infer<typeof callTimeSchema>;
const personalCallSchema = z
  .object({ scenarioId: uuidSchema(), title: z.string() })
  .meta({ id: "PersonalCall" });
export const unitCallsSchema = z
  .object({
    call: practiceCallSchema,
    current: unitCallSchema.nullable(),
    earlier: z.array(unitCallSchema),
    goalId: uuidSchema(),
    hasPaper: z.boolean(),
    mock: speakingMockExamSchema.nullable(),
    personal: personalCallSchema.nullable(),
    time: callTimeSchema.nullable(),
  })
  .meta({ id: "UnitCalls" });
export type UnitCalls = z.infer<typeof unitCallsSchema>;
export const callHistoryQuerySchema = z.object({ cursor: uuidSchema().optional() });
const pastCallSchema = z
  .object({
    atLevel: z.int().nullable(),
    bandHigh: z.number().nullable(),
    bandLow: z.number().nullable(),
    character: z.string(),
    conversationId: uuidSchema(),
    endedAt: z.iso.datetime(),
    goals: z.int(),
    level: z.string(),
    met: z.int(),
    rated: z.int().nullable(),
    stars: z.int().nullable(),
    title: z.string(),
  })
  .meta({ id: "PastCall" });
export type PastCall = z.infer<typeof pastCallSchema>;
export const callHistorySchema = z
  .object({ items: z.array(pastCallSchema), nextCursor: uuidSchema().nullable() })
  .meta({ id: "CallHistory" });
export type CallHistory = z.infer<typeof callHistorySchema>;
