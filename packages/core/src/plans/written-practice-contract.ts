import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import {
  writingAvailabilitySchema,
  writingDecimalsSchema,
  writingNeedsChoiceSchema,
  writingRangeSchema,
  writingScaleSchema,
  writingTaskSchema,
  writingUnitSchema,
  writtenTasksSchema,
} from "../exams/essays/writing-contract";
import { writtenPartPointsSchema } from "../exams/scoring/written-points-contract";
import { WRITTEN_CADENCES } from "./path/plan-state";

const writtenVersionSchema = z.object({
  criteria: z.object({ complete: z.int().nonnegative(), total: z.int().nonnegative() }).optional(),
  decimals: writingDecimalsSchema.optional(),
  range: writingRangeSchema.nullable(),
});

const writtenSubjectSchema = z.object({
  answers: z.array(
    writtenVersionSchema.extend({
      attemptId: uuidSchema().describe("The answer's latest version"),
      date: z.iso.date(),
      estimatedLines: z.int().nonnegative().optional().describe("The latest version's length"),
      latestRewrite: writtenVersionSchema
        .optional()
        .describe(
          "The latest version's result, excluded from the estimate; absent when there is one version, or when the first was graded in another unit and the answer's own result is the latest's",
        ),
      lines: z.int().positive().nullable(),
      taskKey: z.string(),
      title: z.string(),
      unit: writingUnitSchema.optional(),
      versions: z.int().positive(),
    }),
  ),
  availability: writingNeedsChoiceSchema.optional(),
  decimals: writingDecimalsSchema.optional(),
  minutes: z.int().positive().nullable().optional(),
  points: writtenPartPointsSchema,
  questions: z.int().positive().optional(),
  scale: writingScaleSchema.optional(),
  share: z.number().positive().max(1).nullable().optional(),
  tasks: writtenTasksSchema.optional(),
  trend: z.array(
    z.object({
      contentShare: z.number().min(0).max(1).nullable(),
      date: z.iso.date(),
      errors: z.int().nonnegative(),
      presentationShare: z.number().min(0).max(1).nullable(),
    }),
  ),
  writeActions: z
    .array(
      z.object({
        availability: z.discriminatedUnion("status", [
          ...writingAvailabilitySchema.options,
          writingNeedsChoiceSchema,
        ]),
        blockId: uuidSchema()
          .optional()
          .describe("An unfinished extra writing block for this task"),
        taskKey: z.string(),
        writingTask: writingTaskSchema.optional(),
      }),
    )
    .optional(),
});

export const writtenPracticeSchema = z
  .object({
    cadence: z
      .enum(WRITTEN_CADENCES)
      .meta({
        description:
          "How often the written tests come up between lesson sets: weekly (the default, about every `lessonsBetween.weekly` lessons), biweekly (half as often) or finalWeeks (once a week in the final weeks before the exam). The names come from an older weekly plan. Change it with a setWrittenCadence plan operation",
      }),
    finalWeeksFrom: z.iso
      .date()
      .nullable()
      .meta({
        description:
          "The first day of the final weeks before the exam; null when the exam has no date, so finalWeeks isn't offered",
      }),
    lessonsBetween: z
      .object({ biweekly: z.int().positive(), weekly: z.int().positive() })
      .meta({
        description:
          "About how many lessons apart the written tests come up with each spaced cadence, as a learner counts lessons",
      }),
    parts: z
      .array(z.string())
      .meta({ description: "The written tests, as the plan's areas name them" }),
    subjects: z.array(writtenSubjectSchema).optional(),
  })
  .meta({ id: "WrittenPractice" });

export type WrittenPractice = z.infer<typeof writtenPracticeSchema>;
