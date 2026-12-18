import { lowercaseUuid } from "@zoonk/utils/uuid";
import { z } from "zod";
import { examChoicePickSchema } from "../exams/choices/exam-choice-contract";
import { LANGUAGE_ACTIVITY_TYPES } from "../language/activities/language-activities";
import { deepenTopicOperationSchema } from "./deepen-operation-contract";
import {
  setAimOperationSchema,
  setLanguageFocusOperationSchema,
} from "./language-operation-contract";
import {
  AREA_STARTS,
  BASE_CHOICES,
  DIFFICULTY_BIASES,
  MOCK_CADENCES,
  PRACTICE_AMOUNTS,
  WRITTEN_CADENCES,
  toolChoiceSchema,
} from "./path/plan-state";

export const MAX_OPERATIONS = 10;
const MAX_AREAS = 20;
export const MAX_PART_NAME_LENGTH = 80;
const MAX_PART_SKILLS = 200;
const MAX_BASE_CHOICES = 200;

const areasSchema = z
  .array(z.string().trim().min(1))
  .max(MAX_AREAS)
  .meta({ description: "Area names exactly as the plan lists them" });

const focusPartInputSchema = z
  .object({
    area: z.string().trim().min(1).meta({ description: "One of the operation's `areas`" }),
    name: z
      .string()
      .trim()
      .min(1)
      .meta({
        description: `The part as the learner says it, such as biology and chemistry. A request's name is at most ${MAX_PART_NAME_LENGTH} characters`,
      }),
    skillIds: z
      .array(z.string().trim().min(1).overwrite(lowercaseUuid))
      .min(1)
      .max(MAX_PART_SKILLS)
      .meta({ description: "The area's skills in the part, from the plan's graph" }),
  })
  .meta({ id: "PlanFocusPart" });

const MAX_MOCK_TURNS = 7;

const untilSchema = z.iso
  .date()
  .nullable()
  .meta({
    description:
      "The last learner-local day the choice holds; after it the usual comes back. Null keeps it until changed",
  });

const activitiesSchema = z
  .array(z.enum(LANGUAGE_ACTIVITY_TYPES))
  .min(1)
  .max(LANGUAGE_ACTIVITY_TYPES.length);

const setAreaStartOperationSchema = z
  .object({
    areas: areasSchema.min(1),
    kind: z.literal("setAreaStart"),
    start: z
      .enum(AREA_STARTS)
      .meta({
        description:
          "pastBasics: these areas start past their foundations, at their higher bands (the learner said their lessons are too basic). basics: they start from their foundations again",
      }),
  })
  .strict();

const setExtrasOperationSchema = z
  .object({ kind: z.literal("setExtras"), skillIds: z.array(z.string().min(1)).max(100) })
  .strict()
  .describe(
    "Sets the optional exam skills the learner chose. New skills must be offered by the current plan.",
  );

export const contentOperationSchemas = [
  z
    .object({
      areas: areasSchema,
      kind: z.literal("focusAreas"),
      parts: z
        .array(focusPartInputSchema)
        .max(MAX_AREAS)
        .optional()
        .meta({
          description:
            "Some of `areas` narrowed to the part the learner named (biology and chemistry of a sciences area that also holds physics): only those skills get the focus. Omitted, each area keeps the part it had; an area without a part is focused whole",
        }),
    })
    .strict(),
  z.object({ areas: areasSchema.min(1), kind: z.literal("skipAreas") }).strict(),
  z
    .object({ areas: areasSchema.min(1), kind: z.literal("restoreAreas") })
    .strict()
    .meta({
      description:
        "Brings skipped areas back into the plan and restores the usual depth of reduced areas",
    }),
  z
    .object({ areas: areasSchema.min(1), kind: z.literal("reduceAreas") })
    .strict()
    .meta({
      description:
        "Keeps these areas in the plan at less depth. Focusing or restoring them returns their usual depth",
    }),
  z
    .object({
      activities: activitiesSchema.meta({
        description: "Language practice to leave out of lessons, such as writing",
      }),
      kind: z.literal("skipActivities"),
    })
    .strict(),
  z.object({ activities: activitiesSchema, kind: z.literal("restoreActivities") }).strict(),
  z
    .object({
      amount: z
        .enum(PRACTICE_AMOUNTS)
        .meta({
          description:
            "The practice that closes the learner's blocks of lessons: off (none), less (every second block), usual (every block) or more (every block, at ten questions). What ends a stage (the Trickster's fight, a unit's call) always stays",
        }),
      kind: z.literal("setPractice"),
      until: untilSchema,
    })
    .strict(),
  z
    .object({
      kind: z.literal("setReview"),
      off: z
        .boolean()
        .meta({ description: "True leaves the daily review out; a review already started stays" }),
      until: untilSchema,
    })
    .strict(),
  z
    .object({
      cadence: z
        .enum(MOCK_CADENCES)
        .meta({
          description:
            "When mock exams come on their own between blocks of lessons: usual (by lessons studied, weekly near the exam), weekly (once a calendar week) or off (never on their own; the all-topic test goes with them)",
        }),
      kind: z.literal("setMockCadence"),
    })
    .strict(),
  z
    .object({
      kind: z.literal("addMockTurns"),
      turns: z
        .array(
          z
            .object({
              day: z
                .int()
                .positive()
                .nullable()
                .meta({ description: "The exam day whose paper it sits; null for a one-day exam" }),
              from: z.iso.date().meta({ description: "The learner-local day it's due from" }),
            })
            .strict(),
        )
        .min(1)
        .max(MAX_MOCK_TURNS),
    })
    .strict()
    .meta({
      description:
        "Mock exams the learner asked for on days they named. Each is the exam's whole real paper and comes first from its day until it's taken or skipped; no automatic mock, essay or test comes before it",
    }),
  z
    .object({
      froms: z
        .array(z.iso.date())
        .min(1)
        .max(MAX_MOCK_TURNS)
        .meta({ description: "The days of dated mocks to take out; a started one stays" }),
      kind: z.literal("removeMockTurns"),
    })
    .strict()
    .meta({
      description: "Takes mock exams the learner dated, and hasn't started, out of the plan",
    }),
  z.object({ bias: z.enum(DIFFICULTY_BIASES), kind: z.literal("setDifficultyBias") }).strict(),
  z
    .object({
      cadence: z
        .enum(WRITTEN_CADENCES)
        .meta({
          description:
            "When an exam's written tests (an essay, a discursive test) come up between blocks of lessons: weekly (the default), biweekly (half as often) or finalWeeks (once a week in the final weeks before the exam, which needs a date). `WrittenPractice.lessonsBetween` has the counts",
        }),
      kind: z.literal("setWrittenCadence"),
    })
    .strict(),
  z
    .object({
      fullCourse: z
        .boolean()
        .meta({ description: "Whether the learner chooses to keep studying after the exam" }),
      kind: z.literal("setFullCourse"),
    })
    .strict(),
  z
    .object({
      choices: z
        .array(
          z
            .object({
              choice: z
                .enum(BASE_CHOICES)
                .meta({
                  description:
                    "deep: every lesson. essential: the first lessons only (the default). quick: one short lesson with a worked example. skip: none of it",
                }),
              skillId: z
                .string()
                .trim()
                .min(1)
                .overwrite(lowercaseUuid)
                .meta({ description: "One of the plan's `bases`" }),
            })
            .strict(),
        )
        .min(1)
        .max(MAX_BASE_CHOICES),
      kind: z.literal("setBaseChoices"),
    })
    .strict()
    .meta({
      description:
        "How to study some of the plan's bases (`bases`: the skills its topics or final work build on, worth less to the goal than what builds on them). Bases not named keep their choice",
    }),
  setAimOperationSchema,
  setLanguageFocusOperationSchema,
  setAreaStartOperationSchema,
  setExtrasOperationSchema,
] as const;

const savedDateOperationSchema = z.object({
  kind: z.literal("setTargetDate"),
  targetDate: z.iso.date().nullable(),
});

const addSkillsOperationSchema = z.object({
  kind: z.literal("addSkills"),
  skills: z.array(
    z.object({
      area: z.string().nullable().default(null),
      /** Null puts it at the start of the plan. */
      beforeSkillId: z.string().nullable().default(null),
      /** The course that teaches it, when it isn't the goal's own. */
      courseId: z.string().optional(),
      lessons: z.int().min(1),
      name: z.string(),
      /** The study round it joins, when it isn't the one of the skill it goes before. */
      round: z.int().min(0).optional(),
      skillId: z.string(),
    }),
  ),
});

const setToolsOperationSchema = z.object({
  kind: z.literal("setTools"),
  tools: z.array(toolChoiceSchema).min(1),
});

const followNoticeOperationSchema = z.object({ kind: z.literal("followNotice") });

const setNoticeDateOperationSchema = z.object({
  estimated: z.boolean(),
  kind: z.literal("setNoticeDate"),
  targetDate: z.iso.date(),
});

const setExamChoiceOperationSchema = examChoicePickSchema.extend({
  kind: z.literal("setExamChoice"),
});

export const extraOperationSchemas = [
  z.strictObject({ audience: z.enum(["general", "practitioner"]), kind: z.literal("setAudience") }),
  addSkillsOperationSchema,
  deepenTopicOperationSchema,
  setToolsOperationSchema,
  followNoticeOperationSchema,
  setNoticeDateOperationSchema,
  setExamChoiceOperationSchema,
] as const;

export const anyPlanOperationSchema = z.union([
  ...contentOperationSchemas,
  savedDateOperationSchema,
  ...extraOperationSchemas,
]);

export type { DeepenTopicOperation } from "./deepen-operation-contract";

export type PlanOperation = z.infer<typeof anyPlanOperationSchema>;
export type AddedSkill = z.infer<typeof addSkillsOperationSchema>["skills"][number];
