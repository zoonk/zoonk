import { DAYS_PER_WEEK } from "@zoonk/utils/date";
import { lowercaseUuid } from "@zoonk/utils/uuid";
import { z } from "zod";
import { examChoicePickSchema } from "../exams/choices/exam-choice-contract";
import { LANGUAGE_ACTIVITY_TYPES } from "../language/activities/language-activities";
import { LANGUAGE_AIMS } from "../language/aims/language-aims";
import { answerTimeZoneSchema } from "../learner/contract";
import { MAX_PICKABLE_DAILY_MINUTES, MINUTES_PER_DAY, MIN_DAILY_MINUTES } from "./daily-minutes";
import { deepenTopicOperationSchema } from "./deepen-operation-contract";
import {
  AREA_STARTS,
  BASE_CHOICES,
  DIFFICULTY_BIASES,
  PRACTICE_BIASES,
  WRITTEN_CADENCES,
  toolChoiceSchema,
} from "./planner/plan-state";

const MAX_OPERATIONS = 10;
const MAX_AREAS = 20;
const MAX_PART_NAME_LENGTH = 80;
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

const activitiesSchema = z
  .array(z.enum(LANGUAGE_ACTIVITY_TYPES))
  .min(1)
  .max(LANGUAGE_ACTIVITY_TYPES.length);

function scheduleOperationSchemas(maxDailyMinutes: number) {
  return [
    z
      .object({
        kind: z.literal("setDailyMinutes"),
        minutes: z.int().min(MIN_DAILY_MINUTES).max(maxDailyMinutes),
      })
      .strict(),
    z
      .object({
        kind: z.literal("setWeekdayMinutes"),
        minutes: z.int().min(0).max(maxDailyMinutes).meta({ description: "0 makes a rest day" }),
        weekdays: z
          .array(
            z
              .int()
              .min(0)
              .max(DAYS_PER_WEEK - 1),
          )
          .min(1)
          .max(DAYS_PER_WEEK),
      })
      .strict(),
  ] as const;
}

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

function makePlanOperationSchema(maxDailyMinutes: number) {
  return z.discriminatedUnion("kind", [
    ...scheduleOperationSchemas(maxDailyMinutes),
    z
      .object({
        kind: z.literal("addLightWeek"),
        startDate: z.iso.date().meta({ description: "First day of a week at half the time" }),
      })
      .strict(),
    z
      .object({
        from: z.iso
          .date()
          .meta({ description: "The day the week's checkpoint or mock is planned" }),
        kind: z.literal("moveWeeklyEvent"),
        to: z.iso.date().meta({ description: "A later day to take it, within a week" }),
      })
      .strict(),
    z
      .object({
        kind: z.literal("setTargetDate"),
        targetDate: z.iso
          .date()
          .nullable()
          .meta({
            description:
              "The new date, or null for none: after the learner's today (an earlier one is refused with 422 PLAN_CHANGE_INVALID `pastDate`) and at most 3,650 days after it (a later one with 422 TARGET_DATE_OUT_OF_RANGE)",
          }),
      })
      .strict(),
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
          "Brings these areas back to their usual place: skipped ones back in the plan, and ones given less time (`reduceAreas`) their usual time",
      }),
    z
      .object({ areas: areasSchema.min(1), kind: z.literal("reduceAreas") })
      .strict()
      .meta({
        description:
          "Less time for these areas, which stay in the plan (the learner wants less of them): they count half, so their depth and their share of the days go to the other areas first. A focus on one, or `restoreAreas`, gives it its usual time again",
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
    z.object({ bias: z.enum(PRACTICE_BIASES), kind: z.literal("setPracticeBias") }).strict(),
    z.object({ bias: z.enum(DIFFICULTY_BIASES), kind: z.literal("setDifficultyBias") }).strict(),
    z
      .object({
        cadence: z
          .enum(WRITTEN_CADENCES)
          .meta({
            description:
              "When an exam's written tests (an essay, a discursive test) are practiced: weekly (the default, spaced practice), biweekly (every other week and the final stretch) or finalWeeks (only the final weeks before the exam, which needs a date). The total practice stays the same",
          }),
        kind: z.literal("setWrittenCadence"),
      })
      .strict(),
    z
      .object({
        fullCourse: z
          .boolean()
          .meta({
            description:
              "true: study everything, even after the exam. Until the exam the plan stays the one its date shapes (what the exam asks most first, mocks, the final stretch); what doesn't fit before it goes on after the exam at the learner's time. false: the plan ends at the exam and leaves out what doesn't fit. Exams only: other goals study everything by having no date (`setTargetDate` with null)",
          }),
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
                      "deep: every lesson of it, core and depth, with the time what the plan keeps leaves. essential: its core, the first third of its lessons, before what builds on it (the default). quick: one short lesson that sums it up with a worked example. skip: none of it; what builds on it no longer waits for it, and its own topics leave the plan unless another skill teaches them. No choice ever pushes out a topic its core keeps",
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
    z
      .object({ kind: z.literal("fitLessons") })
      .strict()
      .meta({
        description:
          "Brings in the lessons the learner's own time fits by the plan's date, at the time, date and pace their plan has: the plan is planned again from today as a change of theirs plans it, so topics its date left out, or more depth, come in where they fit. The plan offers it as `fitOffer` (GET /v1/goals/{goalId}/plan) when it adds lessons",
      }),
    z
      .object({ aim: z.enum(LANGUAGE_AIMS), kind: z.literal("setAim") })
      .strict()
      .meta({
        description:
          "Language goals only: the level the course goes up to (`languageAim`'s choices on the plan). The plan studies the situations up to that level, sized to the hours it takes from the learner's level, and re-plans from today; it can be undone like any plan change. 422 PLAN_CHANGE_INVALID with reason notLanguage for other goals",
      }),
    setAreaStartOperationSchema,
    setExtrasOperationSchema,
  ]);
}

const planOperationSchema = makePlanOperationSchema(MAX_PICKABLE_DAILY_MINUTES).meta({
  id: "PlanOperation",
});

const savedPlanOperationSchema = makePlanOperationSchema(MINUTES_PER_DAY).meta({
  id: "PlanOperationOutput",
});

export const savedPlanOfferOperationsSchema = z
  .array(savedPlanOperationSchema)
  .min(1)
  .max(MAX_OPERATIONS);

export type LearnerPlanOperation = z.infer<typeof planOperationSchema>;

const addSkillsOperationSchema = z.object({
  kind: z.literal("addSkills"),
  skills: z.array(
    z.object({
      area: z.string().nullable().default(null),
      /** Null puts it at the start of the plan's first phase. */
      beforeSkillId: z.string().nullable().default(null),
      /** The course that teaches it, when it isn't the goal's own. */
      courseId: z.string().optional(),
      lessons: z.int().min(1),
      name: z.string(),
      /** The graph phase it joins, when it isn't the one of the skill it goes before. */
      phase: z.int().min(0).optional(),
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

const fitPhaseDatesOperationSchema = z.object({ kind: z.literal("fitPhaseDates") });

const setExamChoiceOperationSchema = examChoicePickSchema.extend({
  kind: z.literal("setExamChoice"),
});

export const anyPlanOperationSchema = z.union([
  savedPlanOperationSchema,
  addSkillsOperationSchema,
  deepenTopicOperationSchema,
  setToolsOperationSchema,
  followNoticeOperationSchema,
  setNoticeDateOperationSchema,
  fitPhaseDatesOperationSchema,
  setExamChoiceOperationSchema,
]);

export type { DeepenTopicOperation } from "./deepen-operation-contract";

export type PlanOperation = z.infer<typeof anyPlanOperationSchema>;
export type AddedSkill = z.infer<typeof addSkillsOperationSchema>["skills"][number];

/**
 * Only a request caps a part's name: stored plan changes share the operation schema, and a model's
 * name joining an area's parts runs as long as it needs.
 */
function hasShortPartNames({ operations }: { operations: LearnerPlanOperation[] }): boolean {
  return operations.every(
    (operation) =>
      operation.kind !== "focusAreas" ||
      (operation.parts ?? []).every((part) => part.name.length <= MAX_PART_NAME_LENGTH),
  );
}

export const planChangeInputSchema = z
  .object({
    operations: z.array(planOperationSchema).min(1).max(MAX_OPERATIONS),
    timeZone: answerTimeZoneSchema,
  })
  .strict()
  .refine(hasShortPartNames, {
    error: `A part's name is at most ${MAX_PART_NAME_LENGTH} characters`,
  })
  .meta({ id: "PlanChangeInput" });

export type PlanChangeInput = z.infer<typeof planChangeInputSchema>;
