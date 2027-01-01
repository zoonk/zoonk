import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import {
  writingAvailabilitySchema,
  writingDecimalsSchema,
  writingNeedsChoiceSchema,
  writingRangeSchema,
  writingScaleSchema,
  writingTaskSchema,
  writtenTasksSchema,
} from "../exams/essays/writing-contract";
import { writtenPartPointsSchema } from "../exams/scoring/written-points-contract";
import { WRITTEN_CADENCES } from "./path/plan-state";

const writtenVersionSchema = z.object({
  criteria: z.object({ complete: z.int().nonnegative(), total: z.int().nonnegative() }).optional(),
  decimals: writingDecimalsSchema.optional(),
  max: z.number().positive().optional().describe("The question's most points; set with range"),
  range: writingRangeSchema.nullable(),
});

const writtenSubjectSchema = z.object({
  answers: z.array(
    writtenVersionSchema.extend({
      attemptId: uuidSchema().describe("The answer's latest version"),
      date: z.iso.date(),
      latestRewrite: writtenVersionSchema
        .optional()
        .describe(
          "The latest version's result, excluded from the estimate; absent when there is one version, or when the first was graded in another unit and the answer's own result is the latest's",
        ),
      taskKey: z.string(),
      title: z.string(),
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
          "When the plan asks the learner to write an answer, which they can also do any time from the written test's page or the mock exams: finalWeeks (the default, about once a week from `finalWeeksFrom`), weekly (all along, about every `lessonsBetween.weekly` lessons) or biweekly (half as often). The names come from an older weekly plan. Change it with a setWrittenCadence plan operation",
      }),
    finalWeeksFrom: z.iso
      .date()
      .nullable()
      .meta({
        description:
          "The first day finalWeeks asks for a written answer: 30 days before the exam, or halfway to one that was closer when the goal started. Null while the exam has no date, when finalWeeks asks for none",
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
