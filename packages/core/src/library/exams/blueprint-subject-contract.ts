import { z } from "zod";
import { citationSchema } from "./written-grading";

const TOPIC_SHARE_BASES = ["marks", "questions"] as const;

const questionRangeSchema = z.object({
  max: z.number().int().min(0),
  min: z.number().int().min(0),
});

const topicGroupSchema = z.object({
  basis: z
    .enum(TOPIC_SHARE_BASES)
    .optional()
    .meta({ description: "Whether `share` counts the subject's marks or its questions" }),
  citation: citationSchema
    .optional()
    .meta({ description: "The official passage that states this heading's share" }),
  name: z.string(),
  questions: questionRangeSchema
    .optional()
    .meta({ description: "The official range of the subject's questions on this heading" }),
  share: z
    .number()
    .min(0)
    .max(1)
    .optional()
    .meta({
      description:
        "Its official part of the subject; set on every heading of the subject or on none, adding up to 1",
    }),
  topics: z.array(z.string()),
});

const partNumbersSchema = z.object({
  citation: citationSchema,
  maxPoints: z
    .number()
    .positive()
    .nullable()
    .meta({
      description: "The most the subject can earn in the part; null when the notice doesn't say",
    }),
  part: z.string().min(1).meta({ description: "One of the subject's `group` or `otherGroups`" }),
  questions: z
    .number()
    .int()
    .min(1)
    .nullable()
    .meta({ description: "The subject's questions in the part; null when the notice doesn't say" }),
});

const partShareSchema = z.object({
  basis: z
    .enum(TOPIC_SHARE_BASES)
    .meta({ description: "Whether `share` counts the part's marks or its questions" }),
  citation: citationSchema.meta({
    description: "The official passage that states the subject's share of the part",
  }),
  part: z.string().min(1).meta({ description: "One of the subject's `group` or `otherGroups`" }),
  questions: questionRangeSchema
    .optional()
    .meta({ description: "The official range of the part's questions on the subject" }),
  share: z
    .number()
    .min(0)
    .max(1)
    .meta({
      description:
        "Its official part of the part; set on every subject the part seats or on none, adding up to 1",
    }),
});

export const blueprintSubjectSchema = z.object({
  choiceGroup: z.string().nullable().optional(),
  citation: citationSchema,
  group: z.string().nullable().optional(),
  matrix: z.array(z.string()).optional(),
  name: z.string(),
  onlyFor: z
    .array(z.string().min(1))
    .min(1)
    .optional()
    .meta({
      description:
        "The options of a choice whose candidates alone sit the subject, such as the specialties whose general part has it; absent when every candidate does",
    }),
  otherGroups: z.array(z.string().min(1)).min(1).optional(),
  partNumbers: z
    .array(partNumbersSchema)
    .min(1)
    .optional()
    .meta({
      description:
        "What the notice states for the subject in each counted part it sits in, one entry per part",
    }),
  partOf: z.string().nullable().optional(),
  partShares: z
    .array(partShareSchema)
    .min(1)
    .optional()
    .meta({
      description:
        "Its official share of each scored part whose domains are the subjects it seats, one entry per part",
    }),
  questions: z.number().int().nullable(),
  shortName: z.string().nullable().optional(),
  topicGroups: z.array(topicGroupSchema).optional(),
  topics: z.array(z.string()),
  weight: z.number().nullable(),
});
