import { LANGUAGE_FOCUSES } from "@zoonk/utils/language-focus";
import { z } from "zod";
import {
  AREA_STARTS,
  LANGUAGE_ACTIVITIES,
  type WRITTEN_CADENCES,
} from "../plans/normalize-plan-edit";

/**
 * What the buddy can change in a plan, one kind per thing the learner asked. Core checks each
 * against the plan and answers each one, so nothing is folded into a nearby kind or dropped.
 */
const PLAN_CHANGE_KINDS = [
  "focusAreas",
  "reduceAreas",
  "skipAreas",
  "restoreAreas",
  "setAreaStart",
  "addTopics",
  "deepenTopic",
  "reviseDeepening",
  "setReview",
  "setMockCadence",
  "addMockTurns",
  "removeMockTurns",
  "setWrittenCadence",
  "setDifficultyBias",
  "setTargetDate",
  "setFullCourse",
  "addExamStrategy",
  "skipActivities",
  "restoreActivities",
  "setLanguageFocus",
  "setAim",
  "moveChapters",
  "addEasyRound",
  "startLevelBelow",
] as const;

type PlanChangeKind = (typeof PLAN_CHANGE_KINDS)[number];

const MOCK_CADENCES = ["usual", "weekly", "off"] as const;
const DIFFICULTY_BIASES = ["easier", "standard", "harder"] as const;
const LANGUAGE_AIMS = ["A2", "B1", "B2", "C1"] as const;

const CHAPTER_PLACES = ["next", "later", "out"] as const;

/** When the plan asks for the exam's written test, by what each choice is. */
export const WRITTEN_PACES = ["closeToExam", "allAlong", "halfAsOften"] as const;

/** The plan's names say "weekly" for what it counts in lessons, and the buddy repeats what it reads. */
export const CADENCE_OF_PACE: Record<
  (typeof WRITTEN_PACES)[number],
  (typeof WRITTEN_CADENCES)[number]
> = { allAlong: "weekly", closeToExam: "finalWeeks", halfAsOften: "biweekly" };

const MAX_CHAPTERS = 12;
const MAX_WORDS_LENGTH = 300;
const MAX_DAYS = 7;

/**
 * `today`, `tomorrow`, a weekday in English (`thursday`: the next one, today included) or a date
 * (`2027-01-14`). Core turns it into the learner's own date.
 */
const daySchema = z
  .string()
  .regex(
    /^(?:today|tomorrow|monday|tuesday|wednesday|thursday|friday|saturday|sunday|\d{4}-\d{2}-\d{2})$/u,
  );

export const planChangeRequestSchema = z.object({
  activities: z
    .array(z.enum(LANGUAGE_ACTIVITIES))
    .nullable()
    .describe("skipActivities, restoreActivities: kinds of language practice"),
  aim: z.enum(LANGUAGE_AIMS).nullable().describe("setAim: the level a language plan goes up to"),
  areas: z
    .array(z.string())
    .nullable()
    .describe(
      "Area kinds, reviseDeepening: the plan's areas exactly as setup.areas names them; for reviseDeepening, the ones that give up time",
    ),
  bias: z.enum(DIFFICULTY_BIASES).nullable().describe("setDifficultyBias"),
  chapters: z
    .array(z.object({ title: z.string(), to: z.enum(CHAPTER_PLACES) }))
    .max(MAX_CHAPTERS)
    .nullable()
    .describe(
      "moveChapters: each chapter to move, its title exactly as the plan's chapters list it, and where: next (before anything else to do; several come in this order), later (the end of its level) or out",
    ),
  date: daySchema.nullable().describe("setTargetDate: the exam's new date"),
  days: z
    .array(daySchema)
    .max(MAX_DAYS)
    .nullable()
    .describe(
      "addMockTurns: each day the learner named for a full mock exam, in order; removeMockTurns: the days of dated mocks to take out",
    ),
  focus: z.enum(LANGUAGE_FOCUSES).nullable().describe("setLanguageFocus"),
  fullCourse: z
    .boolean()
    .nullable()
    .describe("setFullCourse: true to keep studying after the exam, false to end there"),
  kind: z.enum(PLAN_CHANGE_KINDS),
  lessons: z
    .int()
    .positive()
    .nullable()
    .describe(
      "deepenTopic, reviseDeepening: how many extra lessons, only when the learner says; null otherwise, and the app picks how many",
    ),
  mockCadence: z.enum(MOCK_CADENCES).nullable().describe("setMockCadence"),
  off: z.boolean().nullable().describe("setReview: true leaves the daily review out"),
  start: z.enum(AREA_STARTS).nullable().describe("setAreaStart"),
  until: daySchema
    .nullable()
    .describe(
      "setReview: the last day the choice holds, only when the learner gives one; null keeps it until changed",
    ),
  words: z
    .string()
    .max(MAX_WORDS_LENGTH)
    .nullable()
    .describe(
      "focusAreas when the learner names only part of an area, addTopics, deepenTopic, reviseDeepening: what they want, self-contained, in their language, with every detail the conversation gave (never 'this' or 'the second one')",
    ),
  writtenCadence: z.enum(WRITTEN_PACES).nullable().describe("setWrittenCadence"),
});

export type PlanChangeRequest = z.infer<typeof planChangeRequestSchema>;

/** Why one change of the request isn't on the card. */
const PLAN_CHANGE_REASONS = [
  "alreadySet",
  "afterDeepening",
  "notExam",
  "notLanguage",
  "plusRequired",
  "tooCloseToExam",
  "noOpenCard",
  "unresolved",
  "invalid",
] as const;

export type PlanChangeReason = (typeof PLAN_CHANGE_REASONS)[number];

/** What happened to one requested change: on the card (`included`), or why not. */
export type PlanChangeEntryResult = {
  /** The learner-local dates core resolved the change's days to, when it has any. */
  dates?: string[];
  /** Days the learner named that got no mock: they fall in the exam's last 3 days. */
  datesLeftOut?: string[];
  /** Parts of the change's words the plan couldn't take, in the learner's words. */
  leftOut?: string[];
  kind: PlanChangeKind;
  result: "included" | PlanChangeReason;
};
