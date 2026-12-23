import { GoalKind } from "@zoonk/db/enums";
import { type RegionChoice } from "@zoonk/utils/language-regions";
import { LANGUAGE_CODE_PATTERN, toCanonicalLanguage } from "@zoonk/utils/languages";
import { isValidTimeZone } from "@zoonk/utils/time-zone";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import {
  type ReaderScriptView,
  readingScriptSchema,
} from "../language/reading-script/reading-script-contract";
import { instrumentIdSchema } from "../library/instruments/play-contract";
import { isDraftReadingScript, isDraftRegion, withTargetRegion } from "./_utils/draft-language";
import { type GoalAudience } from "./audience-contract";
import { type GoalCountryFields, type GoalRebuild, countryCodeSchema } from "./country-contract";
import {
  MAX_GOAL_DETAILS_LENGTH,
  MAX_GOAL_PROMPT_LENGTH,
  MAX_GOAL_SOURCES,
  MAX_SAVED_GOAL_TITLE_LENGTH,
} from "./goal-input-limits";

export const MAX_GOALS_AT_ONCE = 3;
const MAX_LANGUAGE_LENGTH = 10;

const languageTagSchema = z
  .string()
  .max(MAX_LANGUAGE_LENGTH)
  .regex(LANGUAGE_CODE_PATTERN, { abort: true });

const languageSchema = languageTagSchema.overwrite((language) => toCanonicalLanguage(language));

export const targetRegionSchema = z.string().regex(/^[A-Z]{2}$/u);

export const regionChoiceSchema = z
  .object({
    code: z.string(),
    name: z.string().meta({ description: "The country's name in the goal's language" }),
    taught: z
      .boolean()
      .meta({ description: "The country whose variety lessons and their audio teach" }),
  })
  .meta({ id: "RegionChoice" }) satisfies z.ZodType<RegionChoice>;

const timeZoneSchema = z
  .string()
  .refine(isValidTimeZone, { error: "Invalid timezone" })
  .meta({ description: "The learner's IANA timezone" });

/**
 * Only core writes these: onboarding's reading of the exam's name, which names an exam's shared
 * content until a notice is linked, research the notice's question formats, which shared questions read,
 * the level test its progress and result, which set the learner's skill levels, an exam goal's
 * Focus test its sitting and summary, onboarding's reading of how much a learn goal asks for,
 * whether a learner's background covers a goal they know nothing of yet, and
 * a language goal's focus, which the card, the reason answer and plan changes set.
 */
const CORE_DETAILS_KEYS: ReadonlySet<string> = new Set([
  "backgroundPlacement",
  "breadth",
  "contentCountrySource",
  "countryDependent",
  "courseStart",
  "declined",
  "examCountries",
  "examName",
  "focusTest",
  "languageFocus",
  "levelTest",
  "noticeFormats",
  "placementTest",
  "skillLevels",
]);

function isCoreDetail([key]: [string, unknown]): boolean {
  return CORE_DETAILS_KEYS.has(key);
}

export function withoutCoreDetails<Value>(details: Record<string, Value>): Record<string, Value> {
  return Object.fromEntries(Object.entries(details).filter((entry) => !isCoreDetail(entry)));
}

export function onlyCoreDetails<Value>(details: Record<string, Value>): Record<string, Value> {
  return Object.fromEntries(Object.entries(details).filter((entry) => isCoreDetail(entry)));
}

const detailsSchema = z
  .record(z.string(), z.json())
  .refine((details) => JSON.stringify(details).length <= MAX_GOAL_DETAILS_LENGTH, {
    error: `Details are at most ${MAX_GOAL_DETAILS_LENGTH} characters as JSON`,
  })
  .meta({
    description: `What onboarding understood: exam, date, target score, course or position, level, reason, purpose, role. At most ${MAX_GOAL_DETAILS_LENGTH} characters as JSON`,
  });

/** A request's details: what only core writes is dropped, while a card read back keeps it. */
const requestDetailsSchema = detailsSchema.overwrite((details) => withoutCoreDetails(details));

export function withoutDraftsCoreDetails<Draft extends { details?: Record<string, unknown> }>(
  drafts: Draft[],
): Draft[] {
  return drafts.map((draft) =>
    draft.details ? { ...draft, details: withoutCoreDetails(draft.details) } : draft,
  );
}

export const goalDraftFields = z
  .object({
    contentCountry: countryCodeSchema
      .nullable()
      .optional()
      .meta({
        description:
          "The content country for a non-exam, non-language goal, or null for its language’s own country. Changing a country-dependent goal rebuilds the same goal, keeps finished lessons, and leaves its current plan usable until the new graph saves. Refused for exam and language goals.",
      }),
    details: detailsSchema.optional(),
    displayName: z.string().trim().min(1).optional(),
    examBlueprintId: uuidSchema().optional(),
    instrument: instrumentIdSchema
      .optional()
      .meta({
        description:
          "A learn goal to play this instrument, or to sing: creating it follows the instrument's own course, in `language`. Refused for other kinds and with `primaryCourseId`",
      }),
    kind: z.enum(GoalKind),
    language: languageSchema.meta({ description: "The language the learner studies in" }),
    primaryCourseId: uuidSchema().optional(),
    prompt: z
      .string()
      .trim()
      .min(1)
      .max(MAX_GOAL_PROMPT_LENGTH)
      .meta({ description: "What the learner typed" }),
    readingScript: readingScriptSchema
      .optional()
      .meta({
        description:
          "The script a language goal's learner reads the language in, one of the language's `scriptChoices`. A tag naming one (`sr-Latn`) is stored as the language (`sr`) with that `readingScript`. Creating the goal saves it as the learner's script for the language (`PUT /me/reading-scripts/{language}`); left out, the learner's script stays as it was. A script the language isn't read in, or one that contradicts the tag, is refused as invalid",
      }),
    targetDate: z.iso
      .date()
      .optional()
      .meta({
        description:
          "The exam date: from tomorrow through calendar day 3,650 after the learner's today, inclusive. A date outside either bound is refused with 422 TARGET_DATE_OUT_OF_RANGE before any goal is created, except on a goal from an onboarding card (`details.onboardingId`): a card's date can stop being ahead after the card was read, so that goal starts without it and its setup asks for one.",
      }),
    targetLanguage: languageTagSchema
      .optional()
      .meta({
        description:
          "The language being learned. A tag with one of the language's countries (`es-AR`) is stored as the language (`es`) with that `targetRegion`, and one with a script the language is read in (`sr-Latn`) as the language (`sr`) with that `readingScript`",
      }),
    targetRegion: targetRegionSchema
      .optional()
      .meta({
        description:
          "A language goal's country, as an ISO 3166-1 alpha-2 code: the buddy and practice calls use its variety, while lessons and their audio stay those of the language. One the language doesn't list, or that contradicts the country in `targetLanguage`, is refused as invalid",
      }),
    title: z.string().trim().min(1).max(MAX_SAVED_GOAL_TITLE_LENGTH),
  })
  .strict();

/** The instrument decides the goal's course, so a request can't name another. */
export function isInstrumentDraft({
  kind,
  primaryCourseId,
}: Pick<z.infer<typeof goalDraftFields>, "kind" | "primaryCourseId">): boolean {
  return kind === "learn" && primaryCourseId === undefined;
}

export const goalDraftSchema = goalDraftFields
  .refine((goal) => goal.kind === "exam" || goal.targetDate === undefined, {
    error: "Only exam goals have an exam date",
    path: ["targetDate"],
  })
  .refine((goal) => goal.kind !== "language" || goal.targetLanguage !== undefined, {
    error: "Language goals need a target language",
    path: ["targetLanguage"],
  })
  .refine((goal) => !goal.instrument || isInstrumentDraft(goal), {
    error: "Only a learn goal without a course can name an instrument",
    path: ["instrument"],
  })
  .refine((goal) => !goal.targetRegion || isDraftRegion(goal), {
    error: "A country must be one of a language goal's countries and agree with its tag",
    path: ["targetRegion"],
  })
  .refine((goal) => !goal.readingScript || isDraftReadingScript(goal), {
    error: "A script must be one a language goal's language is read in and agree with its tag",
    path: ["readingScript"],
  })
  .overwrite((goal) => withTargetRegion(goal))
  .meta({ id: "GoalDraft" });

export const goalCreateInputSchema = z
  .object({
    goals: z
      .array(goalDraftSchema)
      .min(1)
      .max(MAX_GOALS_AT_ONCE)
      .overwrite((drafts) => withoutDraftsCoreDetails(drafts)),
    pauseGoalId: uuidSchema()
      .optional()
      .meta({
        description:
          "An active goal of the learner's to pause in the same write that creates these goals, freeing a slot when their active goals are at their plan's limit. It's paused only when a goal is created, so a refused start pauses nothing; an id that isn't one of the learner's active goals pauses nothing",
      }),
    questionsLater: z
      .literal(true)
      .optional()
      .meta({
        description:
          "The learner goes to lesson 1 before the questions that shape the plan, as the onboarding answer `questionsLater` does after creation. Required questions stay",
      }),
    sourceIds: z
      .array(uuidSchema())
      .max(MAX_GOAL_SOURCES)
      .optional()
      .meta({
        description:
          "Material the learner uploaded with the goal (`POST /v1/uploads`), linked to the main goal so its research and curriculum read it. For an `explain` goal, its explanation is written from the material (a photographed page, a document) and stays private to the learner: it's never shared, matched with other explanations or turned into a public course to go further",
      }),
    timeZone: timeZoneSchema.optional(),
  })
  .strict()
  .meta({ id: "GoalCreateInput" });

export type GoalCreateInput = z.infer<typeof goalCreateInputSchema>;
export type GoalDraft = z.infer<typeof goalDraftSchema>;

export const goalUpdateInputSchema = z
  .object({
    contentCountry: countryCodeSchema
      .nullable()
      .optional()
      .meta({
        description:
          "The content country for a non-exam, non-language goal, or null for its language’s own country. Changing a country-dependent goal rebuilds the same goal, keeps finished lessons, and leaves its current plan usable until the new graph saves. Refused for exam and language goals.",
      }),
    details: requestDetailsSchema.optional(),
    displayName: z.string().trim().min(1).max(MAX_SAVED_GOAL_TITLE_LENGTH).optional(),
    status: z
      .enum(["active", "paused", "archived", "completed"])
      .optional()
      .meta({ description: "Pause, resume, archive or complete the goal" }),
    targetDate: z.iso
      .date()
      .nullable()
      .optional()
      .meta({
        description:
          "An exam goal's new exam date: after the learner's today (an earlier one is refused with 422 PLAN_CHANGE_INVALID `pastDate`) and at most 3,650 days after it (a later one with 422 TARGET_DATE_OUT_OF_RANGE). The goal's current date, even a passed one, can be sent again",
      }),
    targetRegion: targetRegionSchema
      .nullable()
      .optional()
      .meta({
        description:
          "A language goal's country from its `regionChoices`, or null for none. Lessons and the plan don't change. Another country, or one on a goal that isn't a language goal, is refused with 422 TARGET_REGION_NOT_OFFERED",
      }),
    timeZone: timeZoneSchema.optional(),
    title: z.string().trim().min(1).max(MAX_SAVED_GOAL_TITLE_LENGTH).optional(),
  })
  .strict()
  .refine((input) => Object.values(input).some((value) => value !== undefined), {
    error: "At least one field must be provided",
  })
  .meta({ id: "GoalUpdateInput", override: { minProperties: 1 } });

export type GoalUpdateInput = z.infer<typeof goalUpdateInputSchema>;

export type GoalView = GoalCountryFields &
  ReaderScriptView & {
    audience: GoalAudience | null;
    rebuild: GoalRebuild;
    displayName: string;
    createdAt: string;
    details: Record<string, unknown>;
    examBlueprintId: string | null;
    id: string;
    isActive: boolean;
    kind: GoalKind;
    language: string;
    /** A `flag-icons` code: the goal's country's flag, else its language's; null without one. */
    languageFlag: string | null;
    plan: {
      /** False until the planner has written the plan's lessons. */
      ready: boolean;
      lessonsDone: number;
      lessonsKnown?: number;
      lessonsTotal: number;
    } | null;
    primaryCourseId: string | null;
    prompt: string;
    /** The countries a language goal can pick, named in its language; empty for other goals. */
    regionChoices: RegionChoice[];
    status: "active" | "archived" | "completed" | "paused";
    examDate: string | null;
    targetLanguage: string | null;
    /** Set only when the learner asked for a country. */
    targetRegion: string | null;
    timezone: string | null;
    title: string;
  };

export type GoalPathView = GoalView;
