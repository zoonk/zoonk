import { numericEntrySchema, optionSelectSchema } from "@zoonk/ai/tasks/items/item-schemas";
import { partialCreditSchema } from "@zoonk/ai/tasks/research/partial-credit";
import { z } from "zod";
import {
  TOPIC_FREQUENCY_LEVELS,
  pastOptionsSchema,
  pastQuestionsSchema,
  pastTopicFrequencySchema,
} from "./blueprint-past-contract";
import { blueprintSubjectSchema } from "./blueprint-subject-contract";
import { lookedUpPaySchema } from "./looked-up-pay";
import { readingCheckSchema, setAsideReadingSchema } from "./reading-check-contract";
import { citationSchema, sectionTaskSchema } from "./written-grading";

const EXAM_FORMAT_KINDS = [
  "multipleChoice",
  "trueFalse",
  "essay",
  "shortAnswer",
  "numeric",
  "oral",
  "practical",
  "other",
] as const;

const EXAM_DATE_KINDS = [
  "registrationStart",
  "registrationEnd",
  "exam",
  "results",
  "other",
] as const;

/** A subject with one heading is that heading: shares and parts need two to split between. */
export const MIN_HEADINGS = 2;

const blueprintFormatSchema = z.object({
  citation: citationSchema,
  description: z.string(),
  entry: numericEntrySchema.nullable().optional(),
  kind: z.enum(EXAM_FORMAT_KINDS),
  options: z.number().int().nullable(),
  partialCredit: partialCreditSchema.optional(),
  /** The parts named by the documents; absent when the documents leave scope unknown. */
  sections: z.array(z.string()).optional(),
  select: optionSelectSchema.nullable().optional(),
  share: z.number().min(0).max(1).nullable().optional(),
  /** The key of the essay practiced from this format, read from its official words. */
  taskKey: z.string().optional(),
});

const blueprintRuleSchema = z.object({
  citation: citationSchema,
  kind: z.enum(["passMark", "other"]).optional(),
  text: z.string(),
});

export const sectionNavigationSchema = z.object({
  answerChanges: z.number().int().min(0).nullable(),
  forwardOnly: z.boolean(),
  itemSeconds: z.number().int().min(1).nullable(),
  mustAnswer: z.boolean(),
});

export type SectionNavigation = z.infer<typeof sectionNavigationSchema>;

const mockSectionSchema = z.object({
  breakAfterMinutes: z.number().int().min(1).nullable().optional(),
  day: z.number().int().nullable(),
  kind: z.enum(["objective", "written", "listening", "speaking", "practical"]),
  minutes: z.number().int().nullable(),
  name: z.string(),
  navigation: sectionNavigationSchema.nullable().optional(),
  /**
   * What learners read for a written part whose paper's name the objective questions share. Only the
   * learner-exam reader sets it: `name` stays the paper's, which the shared clock and the scoring match.
   */
  ownName: z.string().optional(),
  questions: z.number().int().nullable(),
  session: z.string().optional(),
  /** A written section that lists no tasks is practiced as one, keyed by its official name. */
  taskKey: z.string().optional(),
  tasks: z.array(sectionTaskSchema).optional(),
  tools: z.string().nullable().optional(),
});

const POINTS_MINIMUM_UNITS = ["points", "percent"] as const;

export const pointsMinimumSchema = z.object({
  unit: z.enum(POINTS_MINIMUM_UNITS),
  value: z.number().positive(),
});

export type PointsMinimum = z.infer<typeof pointsMinimumSchema>;

const PART_AS_WRITTEN = "as a subject's `group`, `otherGroups` or `name` writes";

const markingRowSchema = z.object({
  citation: citationSchema,
  format: z
    .enum(EXAM_FORMAT_KINDS)
    .nullable()
    .meta({ description: "The question format it scores; null for every format" }),
  part: z
    .string()
    .nullable()
    .meta({
      description: `The test or block it scores, ${PART_AS_WRITTEN} it; null for the whole exam`,
    }),
  points: z.number().positive().meta({ description: "What a right answer earns" }),
  questions: z
    .number()
    .int()
    .min(1)
    .nullable()
    .meta({ description: "How many questions it covers; null when the notice doesn't say" }),
  select: blueprintFormatSchema.shape.select.meta({
    description:
      "The number of options to select, or all for multiple selection; null when unstated",
  }),
  wrongPoints: z
    .number()
    .min(0)
    .nullable()
    .meta({
      description:
        "Points lost per wrong answer; null when unstated, so the exam-wide penalty share applies",
    }),
});

const scoredPartSchema = z.object({
  citation: citationSchema,
  maxPoints: z
    .number()
    .positive()
    .nullable()
    .meta({ description: "The most points it gives; null when the notice doesn't say" }),
  minimum: pointsMinimumSchema
    .nullable()
    .meta({
      description: "The least every candidate must reach in it; null when none applies to all",
    }),
  name: z.string().meta({ description: `The test or block, ${PART_AS_WRITTEN} it` }),
  qualifying: z
    .boolean()
    .meta({ description: "It only has to reach its minimum and doesn't count toward the result" }),
  questions: z
    .number()
    .int()
    .min(1)
    .nullable()
    .meta({ description: "How many questions it has; null when the notice doesn't say" }),
});

const finalShareSchema = z.object({
  citation: citationSchema,
  parts: z
    .array(z.string())
    .min(1)
    .meta({ description: `The tests or blocks it adds, ${PART_AS_WRITTEN} them` }),
  share: z
    .number()
    .positive()
    .max(1)
    .meta({ description: "The most it adds over the most the final score can reach" }),
});

export type MarkingRow = z.infer<typeof markingRowSchema>;
export type ScoredPart = z.infer<typeof scoredPartSchema>;
export type FinalShare = z.infer<typeof finalShareSchema>;

const scoreTableSchema = z.object({
  citations: z.array(citationSchema).min(1),
  scores: z.array(z.number()).min(2),
  year: z.number().int(),
});

const mockConditionsSchema = z.object({
  adaptive: z.boolean(),
  citations: z.array(citationSchema),
  order: z.string().nullable(),
  scoring: z.object({
    description: z.string(),
    finalShares: z
      .array(finalShareSchema)
      .optional()
      .meta({
        description:
          "Each term of the notice's final-score formula, or each test's stated weight, in the notice's order; absent when the notice doesn't say how tests combine",
      }),
    marking: z
      .array(markingRowSchema)
      .optional()
      .meta({
        description:
          "How a right and a wrong answer score where it differs by test or format, in the notice's order; a question no row covers earns 1 point",
      }),
    method: z.enum(["raw", "wrongCancelsRight", "itemResponseTheory", "scaled", "other"]),
    parts: z
      .array(scoredPartSchema)
      .optional()
      .meta({
        description: "Each test or block the notice gives questions, points or a minimum for",
      }),
    relative: z.boolean().optional(),
    scale: z
      .object({
        fromPercent: z.object({ base: z.number(), perPercent: z.number() }).nullable(),
        max: z.number(),
        min: z.number(),
        name: z.string().nullable(),
        passScore: z.number().nullable(),
        step: z.number().positive().nullable(),
        table: scoreTableSchema.optional(),
      })
      .nullable()
      .optional(),
    totalMinimum: pointsMinimumSchema
      .extend({ citation: citationSchema })
      .nullable()
      .optional()
      .meta({
        description:
          "The least every candidate must reach in the objective tests that count, added together; null when none",
      }),
    wrongPenalty: z.number().min(0).max(1).nullable().optional(),
  }),
  sections: z.array(mockSectionSchema),
  timeLimitMinutes: z.number().int().nullable(),
  totalQuestions: z.number().int().nullable(),
});

const fixedPicksSchema = z
  .array(z.array(z.string()).min(1))
  .optional()
  .meta({
    description:
      "Options taken only as a candidate's whole pick, each list one such pick: an option that alone fills every place, or options taken only together and with no other; absent when every option combines with any other",
  });

export const examStructureSchema = z.object({
  choiceGroups: z
    .array(
      z.object({
        /** The least a candidate takes when candidates choose how many, up to `take`; 0 when they may take none. */
        fewest: z.number().int().min(0).optional(),
        fixedPicks: fixedPicksSchema,
        name: z.string(),
        take: z.number().int().min(2),
      }),
    )
    .optional()
    .meta({
      description:
        "The choices whose candidates take several of the options, by a subject's `choiceGroup`; every other choice takes one",
    }),
  formats: z.array(blueprintFormatSchema),
  mock: mockConditionsSchema.nullable(),
  pastOptions: pastOptionsSchema.nullable().optional(),
  pastQuestions: pastQuestionsSchema.nullable().optional(),
  pastTopicFrequency: pastTopicFrequencySchema.nullable().optional(),
  rules: z.array(blueprintRuleSchema),
  subjects: z.array(blueprintSubjectSchema),
  testedLanguage: z
    .object({ citation: citationSchema, language: z.string() })
    .nullable()
    .optional(),
});

const clockTimeSchema = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/u);

export const examDateSchema = z.object({
  citation: citationSchema,
  date: z.iso.date(),
  kind: z.enum(EXAM_DATE_KINDS),
  label: z.string(),
  startTime: clockTimeSchema.nullable(),
});

export const examEditionSchema = z.object({
  /**
   * Each document read beside the notice, by id, with its content hash when it was read. Absent when
   * that's unknown, such as when the stored mock was kept from documents read before.
   */
  annexHashes: z.record(z.string(), z.string()).optional(),
  check: readingCheckSchema.nullable(),
  citations: z.array(citationSchema),
  dates: z.array(examDateSchema),
  /** A draft or an earlier sitting's official days: only ever a basis for an estimate. */
  expectedFrom: z
    .object({
      /** When a lookup last finished; a claim alone doesn't say what's known. */
      checkedAt: z.iso.datetime().optional(),
      claimedAt: z.iso.datetime().optional(),
      dates: z.array(examDateSchema),
      /** The exam days of each basis a later one replaced: a plan may still sit on one's estimate. */
      earlier: z.array(examDateSchema).optional(),
      /** What the last finished lookup found: the edition's own days, an estimate's basis, or nothing. */
      found: z.enum(["estimate", "nothing", "official"]).optional(),
      /** Earlier notices' exam days: a plan may sit on a later year estimated from one. */
      notices: z.array(examDateSchema).optional(),
      /** As the edition's own, for `dates`: a later calendar can hold sittings the notice doesn't. */
      oneDatePerCandidate: z.boolean().optional(),
    })
    .nullable()
    .optional(),
  /**
   * The options, by name, that are each a job of its own, in a notice read for several jobs. Any other
   * option is part of one exam, such as its language or a job's specialty.
   */
  jobs: z.array(z.string()).optional(),
  noticeUrl: z.string().nullable(),
  /** The exam is held whole on each of its dates and a candidate sits one, as at a test center. */
  oneDatePerCandidate: z.boolean().optional(),
  /** Absent until it was looked up. */
  pay: lookedUpPaySchema.optional(),
  questionCount: z.number().int().nullable(),
  setAside: setAsideReadingSchema.nullable().optional(),
  sourceHash: z.string().nullable(),
  /** Every document the reading read, the notice first, so a new reading reads them all again. */
  sourceIds: z.array(z.string()).optional(),
  timeZone: z.string().nullable(),
  year: z.number().int().nullable(),
});

export const topicFrequencySchema = z.array(
  z.object({
    appearances: z.number().int().min(0).nullable(),
    basis: z.string(),
    citation: citationSchema,
    level: z.enum(TOPIC_FREQUENCY_LEVELS),
    subject: z.string(),
    topic: z.string(),
  }),
);

export type { ReadingCheck, ReadingProblem } from "./reading-check-contract";
type BlueprintSubject = z.infer<typeof blueprintSubjectSchema>;

export type BlueprintTopicGroup = NonNullable<BlueprintSubject["topicGroups"]>[number];
export type PartNumbers = NonNullable<BlueprintSubject["partNumbers"]>[number];
export type PartShare = NonNullable<BlueprintSubject["partShares"]>[number];

export type Citation = z.infer<typeof citationSchema>;
export type ExamStructure = z.infer<typeof examStructureSchema>;
export type ExamEdition = z.infer<typeof examEditionSchema>;
export type TopicFrequency = z.infer<typeof topicFrequencySchema>;
export type ExamDate = z.infer<typeof examDateSchema>;

export type BlueprintContent = {
  edition: ExamEdition;
  structure: ExamStructure;
  topicFrequency: TopicFrequency;
};
