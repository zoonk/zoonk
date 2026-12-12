import { examAreaColorKeySchema } from "@zoonk/core/exams/exam-area-colors";
import { qualifyingPartsSchema, scoreShareSchema } from "@zoonk/core/exams/subject-score-contract";
import {
  TOPIC_FREQUENCY_LEVELS,
  examQuestionsSourceSchema,
} from "@zoonk/core/library/exams/blueprint-past-contract";
import { z } from "zod";

const examMapLevelSchema = z.object({
  mastered: z.number().int().min(0),
  solid: z.number().int().min(0),
  studied: z.number().int().min(0),
  total: z.number().int().min(0),
});

const examMapTopicSchema = z.object({
  appearances: z.number().int().min(0).nullable(),
  frequency: z.enum(TOPIC_FREQUENCY_LEVELS).nullable(),
  name: z.string(),
});

const examMapSubjectSchema = z.object({
  colorKey: examAreaColorKeySchema,
  frequency: z.enum(TOPIC_FREQUENCY_LEVELS).nullable(),
  group: z
    .string()
    .nullable()
    .meta({
      description:
        "Names of the notice's parts that test the subject, joined when there are several. Null when the notice has none.",
    }),
  level: examMapLevelSchema.nullable(),
  name: z.string(),
  qualifyingParts: qualifyingPartsSchema,
  questions: z.number().int().nullable(),
  share: scoreShareSchema,
  topics: z.array(examMapTopicSchema),
});

export const examMapSchema = z
  .object({
    hasFrequency: z.boolean(),
    questionsSource: examQuestionsSourceSchema.meta({
      description:
        "Where the subjects' question counts come from when the notice gives none: the exam's latest edition, as one source counted it",
    }),
    subjects: z.array(examMapSubjectSchema),
    topicCount: z.number().int().min(0),
  })
  .meta({ id: "ExamMap" });
