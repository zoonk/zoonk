import {
  MemoryCategory,
  type MemoryFact,
  type MemoryFactStatus,
  MemoryInsightStatus,
  type MemoryOrigin,
} from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type PlanChangeQuote, quoteSeenSchema } from "../plans/plan-decision-contract";
import { type PlanEffect } from "../plans/planner/plan-effect";
import { MAX_MEMORY_STATEMENT_LENGTH } from "./memory-limits";

const MAX_UNDO_CHANGES = 10;

export const memoryCategorySchema = z
  .enum(MemoryCategory)
  .meta({
    description: "Goals, background, routine, preferences, learning or context",
    id: "MemoryCategory",
  });

const MEMORY_SOURCE_KINDS = ["onboarding", "chat", "session", "call", "profile"] as const;

export const memorySourceSchema = z
  .object({
    id: z
      .string()
      .nullable()
      .meta({
        description: "The goal, tutor question, study session, call or profile question id",
      }),
    kind: z.enum(MEMORY_SOURCE_KINDS),
  })
  .meta({ id: "MemorySource" });

export type MemorySource = z.infer<typeof memorySourceSchema>;

export const memoryFactUpdateSchema = z
  .object({
    category: memoryCategorySchema.optional(),
    statement: z.string().trim().min(1).max(MAX_MEMORY_STATEMENT_LENGTH).optional(),
  })
  .strict()
  .refine((input) => input.category !== undefined || input.statement !== undefined, {
    message: "Send a new statement, a new category or both",
  })
  .meta({ id: "MemoryFactUpdate", override: { minProperties: 1 } });

export type MemoryFactUpdateInput = z.infer<typeof memoryFactUpdateSchema>;

export const memorySettingsUpdateSchema = z
  .object({
    enabled: z
      .boolean()
      .meta({
        description: "Off stops Zoonk from learning and using facts; the facts stay listed",
      }),
  })
  .strict()
  .meta({ id: "MemorySettingsUpdate" });

export type MemorySettingsUpdateInput = z.infer<typeof memorySettingsUpdateSchema>;

/**
 * swift-openapi-generator clients leave out a required key whose value is null, so an absent id
 * reads as null.
 */
const memoryChangeReferenceSchema = z
  .object({
    factId: uuidSchema()
      .nullable()
      .default(null)
      .meta({ description: "The fact the change added" }),
    previousFactId: uuidSchema()
      .nullable()
      .default(null)
      .meta({ description: "The fact the change replaced or removed" }),
  })
  .strict()
  .refine((change) => change.factId !== null || change.previousFactId !== null, {
    message: "A change needs factId, previousFactId or both",
  })
  .meta({ id: "MemoryChangeReference" });

export type MemoryChangeReference = z.infer<typeof memoryChangeReferenceSchema>;

export const memoryUndoInputSchema = z
  .object({ changes: z.array(memoryChangeReferenceSchema).min(1).max(MAX_UNDO_CHANGES) })
  .strict()
  .meta({ id: "MemoryUndoInput" });

export type MemoryUndoInput = z.infer<typeof memoryUndoInputSchema>;

export const memoryInsightQuerySchema = z
  .object({ goalId: uuidSchema().optional().meta({ description: "Only insights for this goal" }) })
  .strict()
  .meta({ id: "MemoryInsightQuery" });

export type MemoryInsightQuery = z.infer<typeof memoryInsightQuerySchema>;

export const memoryInsightAnswerSchema = z
  .object({
    quote: quoteSeenSchema.meta({
      description:
        "For a plan change insight, send `planChange.quote` as the learner saw it. Accepting applies the change only when this is its current `quote`; otherwise nothing is applied and the insight stays `pending` with its current `effect` and `quote`. Other insights ignore it",
    }),
    status: z
      .enum([MemoryInsightStatus.accepted, MemoryInsightStatus.dismissed])
      .meta({
        description:
          "accepted applies a plan change or acknowledges a tip; dismissed declines a plan change, undoes one already applied or closes a tip",
      }),
  })
  .strict()
  .meta({ id: "MemoryInsightAnswer" });

export type MemoryInsightAnswerInput = z.infer<typeof memoryInsightAnswerSchema>;

export type MemoryFactView = {
  id: string;
  category: MemoryCategory;
  statement: string;
  origin: MemoryOrigin;
  confidence: number | null;
  sensitive: boolean;
  source: MemorySource | null;
  expiresAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

export type MemoryView = { enabled: boolean; facts: MemoryFactView[] };

export type MemoryChange =
  | { action: "added"; fact: MemoryFactView; previous: null }
  | { action: "removed"; fact: null; previous: MemoryFactView }
  | { action: "replaced"; fact: MemoryFactView; previous: MemoryFactView };

export type MemoryExport = {
  exportedAt: Date;
  enabled: boolean;
  facts: (MemoryFactView & {
    profileAnswer: MemoryFact["profileAnswer"];
    status: MemoryFactStatus;
    supersededById: string | null;
    lastUsedAt: Date | null;
    deletedAt: Date | null;
  })[];
  insights: {
    id: string;
    kind: MemoryInsightKindShown;
    message: string;
    status: MemoryInsightStatus;
    createdAt: Date;
  }[];
};

export const memoryInsightKindSchema = z.enum(["tip", "planChange"]);

export type MemoryInsightKindShown = z.infer<typeof memoryInsightKindSchema>;

export type MemoryInsightView = {
  id: string;
  goalId: string | null;
  kind: MemoryInsightKindShown;
  message: string;
  status: MemoryInsightStatus;
  planChange: {
    canApply: boolean;
    effect: PlanEffect | null;
    id: string;
    quote: PlanChangeQuote;
    status: "applied" | "proposed";
  } | null;
  createdAt: Date;
};
