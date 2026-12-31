import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { noSittingSchema, noticeDaySchema } from "../exams/notice-date-schemas";
import { pathNextLevelOfferSchema } from "../goals/next-level-offer-contract";
import { onboardingMissionsSchema } from "../onboarding-missions/onboarding-missions-contract";
import { pathOperationSchema } from "./path-plan-contract";
import { pathCloserSchema, pathStageSchema } from "./path-stage-contract";
import { pathEffectSchema } from "./path/path-effect-contract";
import { BASE_CHOICES } from "./path/plan-state";
import { planProductCourseSchema } from "./plan-course-contract";
import { quoteSeenSchema } from "./plan-decision-contract";
import { type PlanView } from "./plan-view-contract";

const countSchema = z.int().nonnegative();
const lessonsSchema = z.int().positive();
const pathStateSchema = z.enum(["current", "done", "upcoming"]);

const unitCallSchema = z
  .object({
    block: z
      .object({ blockId: uuidSchema(), sessionId: uuidSchema() })
      .nullable()
      .meta({ description: "The study block holding this call while it's under way" }),
    characterName: z.string().nullable(),
    minutes: z.int().positive().meta({ description: "Minutes the call lasts" }),
    planItemId: uuidSchema().nullable(),
    scenarioTitle: z.string().nullable(),
    state: z.enum(["todo", "done", "skipped"]),
  })
  .meta({ id: "PathUnitCall" });

const chapterSchema = z
  .object({
    cells: z
      .array(z.enum(["done", "known", "next", "todo", "writing"]))
      .nullable()
      .meta({
        description:
          "The current chapter's lessons of this stage in order; `next` is the one that comes next, `writing` one not outlined yet. Null for every other chapter",
      }),
    chapterId: uuidSchema()
      .nullable()
      .meta({ description: "Null for topics whose lessons aren't outlined yet" }),
    closers: z
      .array(pathCloserSchema)
      .meta({ description: "Always empty: apps built from v2.13.0 read it" }),
    far: z
      .boolean()
      .meta({
        description:
          "Its lessons aren't outlined, and come after the stages the plan outlines ahead. `skillId` then names the topic",
      }),
    key: z
      .string()
      .meta({
        description:
          "Unique in the plan: a chapter whose lessons sit in two stages is listed in both",
      }),
    lessonsDone: countSchema.meta({ description: "Of this stage, studied or known" }),
    lessonsKnown: countSchema
      .optional()
      .meta({
        description:
          "Of lessonsDone, the lessons a test showed the learner already knew. Absent when zero",
      }),
    lessonsTotal: countSchema.meta({
      description: "Of this stage, without the skipped ones; about how many while not outlined",
    }),
    skillId: uuidSchema()
      .nullable()
      .meta({
        description:
          "A `far` row's topic, whose lessons `POST /goals/{goalId}/skills/{skillId}/outline/generations` outlines now. Null for every other row",
      }),
    skills: z
      .array(z.string())
      .meta({
        description:
          "The names of the topics placement found known before their lessons were outlined. Empty for every other row",
      }),
    state: pathStateSchema,
    subject: z
      .string()
      .nullable()
      .meta({ description: "An exam's subject, named as `areas` names it; null otherwise" }),
    title: z.string(),
    unitCall: unitCallSchema
      .nullable()
      .meta({
        description:
          "The call that follows this stage of a language goal, for a learner with Plus; null otherwise",
      }),
    writing: z.boolean().meta({ description: "Its lessons aren't outlined yet" }),
  })
  .meta({ id: "PathChapter" });

const planStageSchema = pathStageSchema
  .extend({
    chapters: z.array(chapterSchema).meta({ description: "The one chapter this stage teaches" }),
    lessonsKnown: countSchema
      .optional()
      .meta({
        description:
          "Of lessonsDone, the lessons a test showed the learner already knew. Absent when zero",
      }),
    state: pathStateSchema.meta({
      description:
        "`done`: its lessons are studied or known and what follows it is over, a lost fight included. `current`: it holds what comes next",
    }),
  })
  .meta({ id: "PlanPathStage" });

const skippedRowSchema = z
  .object({
    items: z
      .array(z.object({ key: z.string(), title: z.string() }))
      .meta({
        description:
          "Its lessons, each of which can be added back alone. Empty for one lesson, and for lessons not outlined yet",
      }),
    key: z
      .string()
      .meta({ description: "What `POST /goals/{goalId}/plan/additions` takes to bring it back" }),
    kind: z
      .enum(["stage", "subject", "chapter", "lesson", "basic"])
      .meta({
        description:
          "`basic`: foundations the plan starts past. `stage` is never sent: apps built from v2.13.0 read it",
      }),
    lessons: countSchema,
    number: z
      .int()
      .positive()
      .nullable()
      .meta({ description: "Always null: apps built from v2.13.0 read it" }),
    title: z
      .string()
      .nullable()
      .meta({ description: "Null only for a row of a kind apps built from v2.13.0 read" }),
  })
  .meta({ id: "PlanSkippedRow" });

const skippedSchema = z
  .object({
    lessons: countSchema,
    rows: z
      .array(skippedRowSchema)
      .meta({ description: "One for the largest thing left out whole, in plan order" }),
  })
  .meta({
    description:
      "What the learner isn't studying: lessons they skipped, lessons a test found known, and the subjects and basics left out",
    id: "PlanSkipped",
  });

const basesSchema = z
  .object({
    items: z.array(
      z
        .object({
          area: z.string().meta({ description: "The plan's area, as plan changes name it" }),
          choice: z
            .enum(BASE_CHOICES)
            .meta({
              description:
                "`deep`: every lesson of it. `essential`: its first lessons only, the default. `quick`: one short lesson. `skip`: none of it",
            }),
          choices: z
            .array(z.enum(BASE_CHOICES))
            .meta({ description: "The choices `setBaseChoices` accepts for it" }),
          lessons: z
            .object({ deep: lessonsSchema, essential: lessonsSchema, quick: lessonsSchema })
            .meta({ description: "How many lessons each way of studying it holds" }),
          name: z.string(),
          neededFor: z
            .array(z.string())
            .meta({ description: "What's built on it and worth more, the most valuable first" }),
          skillId: uuidSchema(),
          studied: z
            .boolean()
            .meta({ description: "Its first lessons are studied and none of it is left to do" }),
        })
        .meta({ id: "PathBase" }),
    ),
    knownCount: countSchema.meta({ description: "Bases a test or a placement found known" }),
  })
  .meta({ id: "PathBases" });

const examDateSchema = z
  .object({
    date: z.iso.date().nullable().meta({ description: "Null while it isn't known" }),
    earlierNotice: z
      .boolean()
      .meta({
        description:
          "The exam's notice is an earlier edition's, so the plan follows that edition's subjects",
      }),
    estimated: z
      .boolean()
      .meta({ description: "The date is the exam's likely day, not a confirmed one" }),
    namedMonth: z
      .boolean()
      .meta({
        description: "The date is the first day of a month the learner named, for that month",
      }),
    noSitting: noSittingSchema,
    noticeDay: noticeDaySchema,
    over: z
      .boolean()
      .meta({ description: "The learner's local date is past the confirmed exam date" }),
    overAt: z.iso
      .datetime()
      .optional()
      .meta({
        description:
          "Start of the learner's local day after the last confirmed exam day. Absent without a confirmed sitting or once it is over",
      }),
  })
  .meta({ id: "PathExamDate" });

/** What the plan shows once it's a path: these fields replace `PlanView`'s of the same subject. */
export const planPathFieldsSchema = z.object({
  bases: basesSchema.nullable(),
  examDate: examDateSchema.nullable().meta({ description: "Null for a goal that isn't an exam" }),
  keepsStudying: z
    .boolean()
    .meta({ description: "The learner chose to go on with the plan after the exam" }),
  next: pathNextLevelOfferSchema
    .nullable()
    .meta({ description: "Where a finished goal can go on; null until it's finished" }),
  numbers: z
    .object({
      known: countSchema.meta({ description: "Lessons a test or a placement found known" }),
      studied: countSchema,
      total: countSchema.meta({ description: "Every lesson in the plan, the known ones included" }),
    })
    .meta({ description: "The plan's lessons", id: "PathNumbers" }),
  pendingRedos: z
    .array(z.object({ id: uuidSchema(), lessonId: uuidSchema(), lessonTitle: z.string() }))
    .meta({ description: "Finished lessons the learner asked to study again" }),
  productCourses: z
    .array(planProductCourseSchema)
    .optional()
    .meta({
      description: "Product courses this plan follows, when their taught releases are known",
    }),
  skipped: skippedSchema,
  stages: z
    .array(planStageSchema)
    .meta({
      description: "The whole plan in order. Empty for a quick explanation, which has none",
    }),
  state: z.enum(["finished", "paused"]).nullable(),
});

export type PlanPathFields = z.infer<typeof planPathFieldsSchema>;

export const pathChangeViewSchema = z
  .object({
    canApply: z.boolean(),
    canUndo: z.boolean(),
    createdAt: z.iso.datetime(),
    effect: pathEffectSchema.nullable(),
    id: uuidSchema(),
    kind: z.string(),
    lessonsKnown: countSchema,
    officialDate: z.object({ date: z.iso.date(), source: z.string().nullable() }).nullable(),
    onboardingMissions: onboardingMissionsSchema
      .nullable()
      .optional()
      .meta({
        description:
          "Only on a decision's response (POST /goals/{goalId}/plan/changes/{changeId}): the learner's onboarding missions after it, `finished` naming those an accepted change finished. Absent everywhere else",
      }),
    operations: z.array(pathOperationSchema),
    quote: quoteSeenSchema,
    reason: z.string().nullable(),
    skippedLessons: z.array(z.string()).optional(),
    source: z.string(),
    status: z.enum(["proposed", "applied", "declined", "undone", "replaced"]),
  })
  .meta({ id: "PathPlanChange" });

export const pathChangePreviewSchema = z
  .object({ effect: pathEffectSchema.nullable(), ready: z.boolean(), unchanged: z.boolean() })
  .meta({ id: "PathPlanChangePreview" });

export type PathChangeView = z.infer<typeof pathChangeViewSchema>;
export type PathChangePreview = z.infer<typeof pathChangePreviewSchema>;

/** `PlanView` as a path, without what placed work on days or measured time. */
export type PlanPathView = PlanView & PlanPathFields & { changes: PathChangeView[] };
