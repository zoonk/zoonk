import { LANGUAGE_FOCUSES } from "@zoonk/utils/language-focus";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { namedOpeningSchema } from "../../brands/openings/contract";
import { targetCutoffSchema } from "../../exams/cutoffs/target-cutoff-contract";
import { goalContentCountrySchema, suggestedCountriesSchema } from "../../goals/country-contract";
import { GOAL_BREADTHS } from "../../goals/goal-breadth";
import { goalClarificationSchema } from "../../goals/goal-clarifications";
import { goalDraftSchema, regionChoiceSchema } from "../../goals/goal-contract";
import { pathGoalDraftSchema } from "../../goals/goal-path-contract";
import { instrumentChoiceSchema } from "../../goals/instrument-choice-contract";
import { languageAimViewSchema } from "../../language/aims/language-aim-schemas";
import { readerScriptFields } from "../../language/reading-script/reading-script-contract";
import { sourceReadStatusSchema } from "../../library/sources/source-contract";
import { draftOpeningFields } from "./draft-opening-contract";
import {
  type GoalUnderstandingView,
  MATERIAL_INTENTS,
  ONBOARDING_DRAFT_STATUSES,
  type OnboardingDraftView,
  type OnboardingExamDate,
  type OnboardingResumeView,
  type StartMaterial,
  type UnderstoodGoalView,
} from "./onboarding-contract";

const examDateSchema = z
  .object({
    date: z.iso.date(),
    estimated: z
      .boolean()
      .meta({
        description:
          "No notice for that year is stored yet: the day the exam usually falls on, to show as an estimate",
      }),
    label: z.string(),
    registrationClosed: z
      .boolean()
      .meta({
        description:
          "The notice gives this sitting's last day to register, and it has passed: left out of the sittings a learner without a date picks from",
      }),
    sitting: z
      .number()
      .int()
      .meta({
        description:
          "Dates sharing it are one sitting, sat in one go: the days a notice numbers 1 to N, its phases however far apart. Several sittings are separate chances to take the whole exam",
      }),
    source: z
      .object({ title: z.string().nullable(), url: z.string() })
      .nullable()
      .meta({ description: "The official page the date was read from; null for an estimate" }),
  })
  .meta({ id: "OnboardingExamDate" }) satisfies z.ZodType<OnboardingExamDate>;

const understoodGoalSchema = z
  .object({
    breadth: z
      .enum(GOAL_BREADTHS)
      .optional()
      .meta({
        description:
          "Learn goals only: whether the words ask for a whole subject (`field`) or one bounded topic or occasion (`bounded`). The goal takes it from the stored card, never from a request",
      }),
    contentCountry: goalContentCountrySchema.nullable().optional(),
    countryDependent: z.boolean().optional(),
    cutoff: targetCutoffSchema
      .nullable()
      .default(null)
      .meta({
        description:
          "The last published cut-off of the target the words named (a course at an institution, a position) with its source, when it's already known: where the bar was, never a promise. Null otherwise",
      }),
    draft: goalDraftSchema.meta({
      description:
        "Ready for POST /goals once the learner confirms or edits it. `details` holds what the words said, the questions they already answered and the onboarding the goals share (`onboardingId`, the draft's id).",
    }),
    examCountries: z
      .array(z.string())
      .optional()
      .meta({
        description:
          "Exam goals the app asks whose exam it is: ISO 3166-1 alpha-2 codes of the countries the exam's name could belong to, offered first in that question. The goal takes it from the stored card, never from a request",
      }),
    examDates: z
      .array(examDateSchema)
      .meta({
        description:
          "The exam's dates for the named year (or the next ones): from its stored notice, or estimated from its usual timing",
      }),
    instrumentChoices: z
      .array(instrumentChoiceSchema)
      .default([])
      .meta({
        description:
          "The instruments a goal to play one can change to for `draft.instrument`, named in the learner's language, the most played first; edit it with field instrument. Empty for other goals",
      }),
    job: namedOpeningSchema
      .nullable()
      .default(null)
      .meta({
        description:
          "Learn goals only: the open job the words name (“support engineer at Acme”), when the company has a page here and its name is its proven website's. Its own plan starts with POST /brands/{brandSlug}/openings/{openingSlug}/goals, by the company's and the opening's slugs; POST /goals starts an ordinary one. Null otherwise",
      }),
    languageAim: languageAimViewSchema
      .nullable()
      .default(null)
      .meta({
        description:
          "Language goals only: the level the words aim for and the aims the card offers instead. Edit it with field targetScore set to one of the choices' aims; null for other goals",
      }),
    languageFocus: z
      .enum(LANGUAGE_FOCUSES)
      .optional()
      .meta({
        description:
          "Language goals not studied for a certificate only: `conversation` when the plan leans toward speaking with people, `balanced` when it gives every skill alike. Read from the words; edit it with field languageFocus. The goal takes it from the stored card, never from a request. Absent for other goals",
      }),
    regionChoices: z
      .array(regionChoiceSchema)
      .default([])
      .meta({
        description:
          "The countries a language goal can pick for `draft.targetRegion`, named in the learner's language; edit it with field targetRegion. Empty for other goals and languages without countries",
      }),
    scriptChoices: readerScriptFields.scriptChoices
      .default([])
      .meta({
        description:
          "The scripts a language goal can be read in, named in the learner's language, for `draft.readingScript`; edit it with field readingScript. Empty for languages written one way",
      }),
    subjectIsDiscipline: z
      .boolean()
      .meta({ description: "Whether the goal is about a professional or academic discipline." }),
    suggested: suggestedCountriesSchema.default([]),
  })
  .meta({ id: "UnderstoodGoal" }) satisfies z.ZodType<UnderstoodGoalView>;

export const goalUnderstandingViewSchema = z
  .discriminatedUnion("status", [
    z.object({
      goals: z.array(understoodGoalSchema).min(1).meta({ description: "The main goal first" }),
      status: z.literal("goals"),
    }),
    z.object({
      question: z.string().meta({ description: "The question as a short title" }),
      status: z.literal("explain"),
    }),
    z.object({
      instrument: z
        .string()
        .meta({
          description:
            "One Zoonk doesn't teach, in the learner's words. The basics of music can be created as a learn goal instead",
        }),
      instrumentChoices: z
        .array(instrumentChoiceSchema)
        .default([])
        .meta({
          description:
            "The instruments Zoonk teaches, named in the learner's language, the most played first. Picking one creates a learn goal with that `instrument` from this draft",
        }),
      status: z.literal("instrument"),
    }),
    z.object({
      choices: z
        .array(z.string())
        .meta({ description: "Suggested answers. Empty for a free-text answer." }),
      question: z
        .string()
        .meta({
          description:
            "The next question in the learner’s language. Empty for an older draft that needs the learner’s words again.",
        }),
      status: z.literal("unclear"),
    }),
    z.object({ status: z.literal("unsafe") }),
  ])
  .meta({ id: "GoalUnderstanding" }) satisfies z.ZodType<GoalUnderstandingView>;

const draftSourceSchema = z
  .object({
    id: uuidSchema(),
    readStatus: sourceReadStatusSchema,
    title: z
      .string()
      .meta({ description: "The file's name or the link's title; empty for pasted text" }),
  })
  .meta({ id: "OnboardingDraftSource" });

export const startMaterialSchema = z
  .object({
    revision: uuidSchema()
      .nullable()
      .meta({
        description:
          "Changes with each save, including removal of the last upload. Null before the first save",
      }),
    sources: z.array(draftSourceSchema),
  })
  .meta({ id: "StartMaterial" }) satisfies z.ZodType<StartMaterial>;

export const onboardingDraftViewSchema = z
  .object({
    activeGoalsLeft: z
      .int()
      .nullable()
      .meta({
        description:
          "How many more goals the learner's plan follows now: its cap less the active goals they follow, read with this response; null on Plus. Only this many of the card's first goals can start now, so send only those; the card still returns the rest, which need Plus, and they stay on the draft to start from the learner's goals once one of the card's goals has started and another fits. At 0, the plan follows no more goals. When `goalId` is set, the draft already started that goal.",
      }),
    clarifications: z
      .array(goalClarificationSchema.meta({ id: "GoalClarification" }))
      .optional()
      .meta({
        description: "Questions already answered in order, when the learner clarified their goal.",
      }),
    generationId: z
      .string()
      .nullable()
      .meta({
        description:
          "The run reading the words, followed live at `GET /v1/generations/{generationId}/events` (`readGoal`, `findExamDates` when the words name an exam, then `understandingReady`); null when none is needed or none started yet",
      }),
    goalId: uuidSchema()
      .nullable()
      .meta({ description: "The main goal created from the draft once the learner confirmed it" }),
    id: uuidSchema(),
    materialIntent: z
      .enum(MATERIAL_INTENTS)
      .nullable()
      .meta({
        description:
          "What the learner wants from `sources`: `exam` to prepare for a test on it, `understand` to learn what it covers. The learner's choice when they sent one; otherwise read from their words once the draft is understood (null while it's read, for a public exam the material only helps with, and without material). The main goal created from the draft carries it in `details.materialIntent`. Clients send it back only when the learner chooses again",
      }),
    materialMissing: z
      .boolean()
      .meta({
        description:
          "Material sent with the words is gone: an id no longer names one of the learner's uploads. `sources` leaves it out, and the goal is read and created without it",
      }),
    ...draftOpeningFields,
    prompt: z.string().meta({ description: "What the learner typed" }),
    sources: z
      .array(draftSourceSchema)
      .meta({
        description:
          "The learner's uploads in the order they attached them, including uploads with no readable text. A merged upload is its shared copy. The draft's main goal is created with every upload `sourceIds` still names",
      }),
    status: z
      .enum(ONBOARDING_DRAFT_STATUSES)
      .meta({
        description:
          "`understanding` while the words are read, `understood` once `understanding` is there, `failed` when they couldn't be read (start it again)",
      }),
    timeZone: z
      .string()
      .meta({
        description:
          "The IANA zone the draft counts the learner's today in. A `targetDate` fix is accepted from the day after that today through 3,650 days after it, so a date picker offers exactly those days",
      }),
    understanding: goalUnderstandingViewSchema
      .nullable()
      .meta({ description: "What was understood, with the learner's fixes; null until then" }),
  })
  .meta({ id: "OnboardingDraft" }) satisfies z.ZodType<OnboardingDraftView>;

export const onboardingResumeSchema = z
  .object({
    resume: z
      .discriminatedUnion("kind", [
        z.object({
          draftId: uuidSchema().meta({ description: "Read it at GET /goal-understandings/{id}" }),
          kind: z.literal("draft"),
          prompt: z.string().meta({ description: "What the learner typed" }),
        }),
        z.object({
          goalId: uuidSchema().meta({ description: "Continue at GET /goals/{goalId}/onboarding" }),
          kind: z.literal("goal"),
          title: z.string(),
        }),
        z.object({ kind: z.literal("today") }),
      ])
      .nullable()
      .meta({
        description:
          "A goal typed but not confirmed yet, the newest goal whose plan wasn't shown yet, or the day; null when there's nothing to continue",
      }),
  })
  .meta({ id: "OnboardingResume" }) satisfies z.ZodType<{ resume: OnboardingResumeView | null }>;

const pathUnderstoodGoalSchema = understoodGoalSchema
  .extend({ draft: pathGoalDraftSchema })
  .meta({ id: "PathUnderstoodGoal" });

const pathGoalUnderstandingViewSchema = z
  .discriminatedUnion("status", [
    z.object({ goals: z.array(pathUnderstoodGoalSchema).min(1), status: z.literal("goals") }),
    goalUnderstandingViewSchema.options[1],
    goalUnderstandingViewSchema.options[2],
    goalUnderstandingViewSchema.options[3],
    goalUnderstandingViewSchema.options[4],
  ])
  .meta({ id: "PathGoalUnderstanding" });

export const pathOnboardingDraftViewSchema = onboardingDraftViewSchema
  .extend({ understanding: pathGoalUnderstandingViewSchema.nullable() })
  .meta({ id: "PathOnboardingDraft" });
