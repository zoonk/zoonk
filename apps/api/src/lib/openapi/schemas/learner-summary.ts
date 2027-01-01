import { goalAudienceSchema } from "@zoonk/core/goals/audience-contract";
import {
  countryCodeSchema,
  goalCountryFieldsSchema,
  goalRebuildSchema,
} from "@zoonk/core/goals/country-contract";
import { goalCreateInputSchema, regionChoiceSchema } from "@zoonk/core/goals/goal-contract";
import { readerScriptFields } from "@zoonk/core/language/reading-script/reading-script-contract";
import { goalNumberSchema } from "@zoonk/core/plans/goal-number-contract";
import { stopSchema } from "@zoonk/core/stops/goal-next-contract";
import { BuddyGlasses, BuddyKind, CourseLevel, GoalKind, GoalStatus } from "@zoonk/db";
import { BELT_COLORS_ORDER } from "@zoonk/utils/belt-level";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";

const beltColorSchema = z.enum(BELT_COLORS_ORDER);
const millisecondsSchema = z.int().meta({ description: "Milliseconds since the epoch" });

const learnerSummaryCompanySchema = z
  .object({
    color: z
      .string()
      .nullable()
      .meta({ description: "`#rrggbb`, behind its initials when it has no `logo`" }),
    lessonsBackAt: millisecondsSchema
      .nullable()
      .meta({
        description:
          "When the company pays for this goal's lessons again, in milliseconds since the epoch. Null unless its month's limit is what stopped it; until then the goal's lessons are on the learner's own plan",
      }),
    logo: z.string().nullable(),
    name: z.string(),
    slug: z
      .string()
      .meta({ description: "Its name in its addresses, as `GET /brands/{brandSlug}` takes it" }),
  })
  .meta({ id: "LearnerSummaryCompany" });

const learnerSummaryGoalSchema = z
  .object({
    ...goalCountryFieldsSchema.shape,
    audience: goalAudienceSchema
      .nullable()
      .meta({
        description:
          "Whom a learn goal's lessons are written for, and whether that's changing; null for other goals and for a subject that isn't a field someone works in, unless its lessons were written for one",
      }),
    company: learnerSummaryCompanySchema
      .nullable()
      .meta({
        description:
          "The company whose plan the goal is; null for a goal of the learner's own, and once the company's page is taken down",
      }),
    ...readerScriptFields,
    courseChapterId: uuidSchema()
      .nullable()
      .meta({
        description:
          "The chapter of `courseId`'s course that holds the goal's next lesson, so that course's page marks where the learner is; null when `courseId` is null, the goal has no lesson left, or its next lesson isn't written into a chapter yet",
      }),
    courseId: uuidSchema()
      .nullable()
      .meta({
        description:
          "The Library course the goal follows while it's active and not an explanation, so that course's page offers to continue it instead of starting it again; null for any other goal",
      }),
    courseLevel: z
      .enum(CourseLevel)
      .nullable()
      .meta({
        description:
          "The level of the goal's next lesson in `courseId`'s course, so that course's page opens its outline there instead of at its first level; null when `courseId` is null or the goal has no lesson left",
      }),
    displayName: z.string(),
    examDate: z.iso.date().nullable(),
    examJob: z
      .string()
      .nullable()
      .meta({
        description:
          "Which of its exam page's `jobs` the goal is for, by name, so the page offers to continue that one and to start another; null for any other goal",
      }),
    examJobId: z
      .string()
      .nullable()
      .meta({ description: "That job's `id` on the exam's page, the same in every language" }),
    id: uuidSchema(),
    isActive: z.boolean().meta({ description: "The goal the tabs show" }),
    isSettingUp: z
      .boolean()
      .meta({
        description:
          "The goal's plan hasn't been shown yet, so continuing it opens its setup instead of Learn",
      }),
    kind: z.enum(GoalKind),
    language: z
      .string()
      .meta({
        description:
          "The language the goal is studied in; its country pickers request `GET /countries` in it",
      }),
    languageFlag: z
      .string()
      .nullable()
      .meta({
        description:
          "A language goal's flag, as flag-icons names it: its `targetRegion`'s when set, else its language's, as a language course's (a country's two-letter code, or a region's: `es-ct`, `gb-wls`, `arab`); null for other goals",
      }),
    rebuild: goalRebuildSchema,
    regionChoices: z
      .array(regionChoiceSchema)
      .meta({
        description:
          "The countries a language goal can set as `targetRegion`, named in the goal's language and sorted by name; empty for other goals and languages without countries",
      }),
    startCourseIds: z
      .array(uuidSchema())
      .optional()
      .meta({
        description:
          "Courses whose start opens this goal, including its source and their editions. An exam's page is in every goal on that exam, which `examJob` tells apart",
      }),
    status: z.enum(GoalStatus),
    targetLanguage: z.string().nullable(),
    targetRegion: z
      .string()
      .nullable()
      .meta({
        description:
          "A language goal's country, a two-letter code, only when the learner asked for one",
      }),
    title: z.string(),
  })
  .meta({ id: "LearnerSummaryGoal" });

const learnerSummarySchema = z
  .object({
    account: z.object({ email: z.string(), image: z.string().nullable(), name: z.string() }),
    activeGoalId: uuidSchema().nullable().meta({ description: "The goal the tabs show" }),
    analytics: z
      .object({
        disabled: z.boolean().meta({ description: "Zoonk keeps the account out of its analytics" }),
        goal: z
          .object({ kind: z.enum(GoalKind), stage: z.int().nullable() })
          .nullable()
          .meta({ description: "The active goal's kind and the plan stage it's in" }),
        plan: z.string().meta({ description: 'The subscription\'s plan, or "free"' }),
        shareUsageData: z
          .boolean()
          .nullable()
          .meta({ description: "The learner's usage data choice, or null before one" }),
        usageDataSharing: z
          .boolean()
          .nullable()
          .meta({
            description:
              "Whether the native analytics SDK may run: true permits it, false prohibits it, and null requires an explicit choice in the request country.",
          }),
        username: z.string().nullable(),
      })
      .meta({
        description: "What analytics attach to the learner's events",
        id: "LearnerSummaryAnalytics",
      }),
    buddy: z
      .object({
        beltColor: beltColorSchema,
        energy: z
          .number()
          .nullable()
          .meta({ description: "Energy, or null until the learner has learned something" }),
        glasses: z.enum(BuddyGlasses),
        kind: z.enum(BuddyKind),
        name: z.string().nullable(),
        studiedToday: z.boolean(),
      })
      .meta({ description: "The buddy as the tabs draw it" }),
    goals: z
      .array(learnerSummaryGoalSchema)
      .meta({ description: "Goals not archived, the active one first, then oldest first" }),
    homeCountry: countryCodeSchema.nullable(),
    identity: z.object({
      expiresAt: millisecondsSchema.meta({ description: "When the session ends" }),
      isAnonymous: z.boolean().meta({ description: "A guest without an account yet" }),
      signedInAt: millisecondsSchema,
      userId: uuidSchema(),
    }),
    level: z
      .object({ color: beltColorSchema, level: z.int() })
      .nullable()
      .meta({ description: "The belt and level, or null before any learning" }),
    missions: z
      .object({ done: z.int(), total: z.int() })
      .nullable()
      .meta({ description: "Today's missions, or null on a day without any" }),
    next: stopSchema
      .pick({ easier: true, key: true, kind: true, minutes: true, number: true, title: true })
      .nullable()
      .meta({
        description:
          "The active goal's next stop, as `GET /goals/{goalId}/next` names it; null without an active goal or while it has no stop to start",
        id: "LearnerSummaryNext",
      }),
    nextChangeAt: millisecondsSchema.meta({
      description:
        "When the summary changes without a write: the active goal's next local midnight, a midnight that changes a goal's days left, the UTC allowance reset, the end of a day carried over from the night before, the subscription's next change, a goal's `company.lessonsBackAt` or the session's end",
    }),
    places: z
      .object({
        certificates: z
          .boolean()
          .meta({
            description:
              "The learner holds a certificate to list (`GET /me/certificates`), whatever the goal",
          }),
        exam: z.boolean(),
        lessons: z
          .boolean()
          .meta({
            description:
              "The current goal has a completed or saved lesson, or the learner has a completed lesson when no goal is selected",
          }),
        mindMaps: z
          .boolean()
          .meta({
            description:
              "The learner has the Mind maps place: always true, since every learner can make maps of their own (`GET /mind-maps`). A learn or exam goal also has chapter maps there (`GET /goals/{goalId}/mind-maps`)",
          }),
        mistakes: z
          .boolean()
          .meta({
            description:
              "The learner has open mistakes with practice material in the current goal, or across their history when no goal is selected",
          }),
        speaking: z.boolean(),
      })
      .meta({
        description: "The places beside the tabs: the active goal's own, and the certificates",
      }),
    progress: goalNumberSchema
      .nullable()
      .meta({
        description:
          "How much of the active goal's plan is done, as `GET /learn` has it. Null without an active goal or a plan, and for a quick explanation",
      }),
    readAt: millisecondsSchema,
    tier: z.enum(["free", "guest", "plus"]),
    timeZone: z.string().nullable().meta({ description: "The active goal's saved time zone" }),
    waitingGoals: z
      .array(
        z
          .object({
            displayName: z.string(),
            id: z.string(),
            input: goalCreateInputSchema.meta({ description: "POST /goals as it is to start it" }),
            languageFlag: z
              .string()
              .nullable()
              .meta({
                description:
                  "The flag the goal shows once started, as a goal's `languageFlag`: a language goal's country when its `input` names one, else its language's; null for other goals",
              }),
            locked: z
              .boolean()
              .meta({
                description:
                  "True when the learner's plan follows no more goals at once: POST /goals lists it in `refused`",
              }),
          })
          .meta({ id: "LearnerSummaryWaitingGoal" }),
      )
      .meta({
        description:
          "Goals typed together with the learner's goals that their plan didn't start, kept so they start without typing them again. Listed under the learner's goals until started, or until every goal started with them is archived",
      }),
  })
  .meta({ id: "LearnerSummary" });

export const learnerSummaryResponseSchema = z
  .object({ summary: learnerSummarySchema })
  .meta({ id: "LearnerSummaryResponse" });
