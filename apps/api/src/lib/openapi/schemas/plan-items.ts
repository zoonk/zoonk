import { PlanItemKind, PlanItemStatus } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { weeklyActivitySchema } from "./checkpoint-evidence";

const isoDateSchema = z.iso.date();

export const planItemSchema = z
  .object({
    chapterId: uuidSchema().nullable(),
    id: uuidSchema()
      .nullable()
      .meta({
        description:
          "null for selected in-memory work until the learner opens the day: it has nothing to open yet",
      }),
    kind: z.enum(PlanItemKind),
    lessonId: uuidSchema().nullable(),
    lessons: z
      .int()
      .nonnegative()
      .meta({
        description:
          "How many lessons it holds on its day: 1 for a written lesson, an estimate from its size for a day's share of lessons still being written, 0 for other work",
      }),
    minutes: z.number().nullable(),
    requiresPlus: z
      .boolean()
      .meta({ description: "Free exam plans cover the first week and no mock exams" }),
    scheduledFor: isoDateSchema.nullable(),
    skillId: uuidSchema().nullable(),
    status: z.enum(PlanItemStatus),
    title: z
      .string()
      .meta({
        description:
          "The lesson's title; for a skill whose lessons are still being written, its course's (empty when unknown or for the goal's own course), or in a language plan the topic's own name",
      }),
    weeklyActivity: weeklyActivitySchema.optional(),
    writing: z
      .boolean()
      .meta({
        description:
          "A stand-in for a skill whose lessons are still being written: `title` is its course's, or in a language plan its topic's",
      }),
  })
  .meta({ id: "PlanItem" });
