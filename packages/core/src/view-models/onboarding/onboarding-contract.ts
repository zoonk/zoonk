import { type ProfileQuestion } from "@zoonk/db/enums";
import { type LanguageFocus } from "@zoonk/utils/language-focus";
import { type RegionChoice } from "@zoonk/utils/language-regions";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import {
  type ExamChoiceView,
  examChoicePickSchema,
} from "../../exams/choices/exam-choice-contract";
import { type TargetCutoff } from "../../exams/cutoffs/target-cutoff-contract";
import {
  type GoalContentCountry,
  type SuggestedCountry,
  countryCodeSchema,
} from "../../goals/country-contract";
import { type DaySplit } from "../../goals/daily-budget";
import { type GoalBreadth } from "../../goals/goal-breadth";
import { type GoalDraft, type GoalView } from "../../goals/goal-contract";
import { MAX_GOAL_PROMPT_LENGTH, MAX_GOAL_SOURCES } from "../../goals/goal-input-limits";
import { reasonAnswerSchema } from "../../language/aims/language-aim-schemas";
import {
  type LanguageAimView,
  type OnboardingLanguageAim,
} from "../../language/aims/language-aims";
import { type SourceReadStatus } from "../../library/sources/source-contract";
import { type GoalWarmUp } from "../../library/warm-ups/warm-up-contract";
import { type NoSitting } from "../../plans/plan-view-contract";
import { type PlanReadiness } from "../../plans/time-advice-contract";
import { learningProfileUpdateSchema } from "../../profile/learning-profile-contract";
import { profileOnboardingAnswerSchemas } from "../../profile/questions/profile-onboarding-contract";
import { type ProfileQuestionsView } from "../../profile/questions/profile-question-contract";
import { MAX_ONBOARDING_ANSWER_LENGTH } from "./onboarding-limits";
import { type OnboardingPlacement } from "./onboarding-placement-contract";
import { scheduleAnswerSchema, timeZoneSchema } from "./schedule-answer-schema";

export { onboardingPlacementSchema } from "./onboarding-placement-contract";

const MAX_KNOWN_SUBJECTS = 40;
const MAX_EXAM_CHOICES = 5;
const MIN_LANGUAGE_LENGTH = 2;
const MAX_LANGUAGE_LENGTH = 10;

export const MATERIAL_INTENTS = ["exam", "understand"] as const;

export type MaterialIntent = (typeof MATERIAL_INTENTS)[number];

export const goalUnderstandingInputSchema = z
  .object({
    goal: z
      .string()
      .trim()
      .min(1)
      .max(MAX_GOAL_PROMPT_LENGTH)
      .meta({ description: "What the learner wants to achieve, in their own words" }),
    language: z
      .string()
      .min(MIN_LANGUAGE_LENGTH)
      .max(MAX_LANGUAGE_LENGTH)
      .meta({ description: "The learner's language, for titles and notes" }),
    materialIntent: z
      .enum(MATERIAL_INTENTS)
      .optional()
      .meta({
        description:
          "What the learner wants from the material in `sourceIds`: `exam` to prepare for a test on it, `understand` to learn what it covers. Left out when they didn't choose; refused without `sourceIds`",
      }),
    sourceIds: z
      .array(uuidSchema())
      .max(MAX_GOAL_SOURCES)
      .optional()
      .meta({
        description:
          "Material the learner attached (`POST /v1/uploads`), in the order they added it. The goal is read together with it, and the draft's main goal is created with it, so POST /goals needs no `sourceIds` for this draft. An id `POST /v1/uploads` returned keeps working after the upload is merged into a shared copy. When an id names none of the learner's uploads, the start is refused with 422 `MATERIAL_UNAVAILABLE` before anything is charged; a repeated id counts once",
      }),
    timeZone: timeZoneSchema,
  })
  .strict()
  .refine((input) => !input.materialIntent || Boolean(input.sourceIds?.length), {
    error: "A material intent needs the material in sourceIds",
    path: ["materialIntent"],
  })
  .meta({ id: "GoalUnderstandingInput" });

export type GoalUnderstandingInput = z.infer<typeof goalUnderstandingInputSchema>;

const ownLevelSchema = z.enum(["none", "basic", "intermediate", "advanced"]);

export type OnboardingOwnLevel = z.infer<typeof ownLevelSchema>;

export const ONBOARDING_PURPOSES = [
  "overview",
  "deep",
  "work",
  "careerChange",
  "refresh",
  "other",
] as const;

export type OnboardingPurpose = (typeof ONBOARDING_PURPOSES)[number];

export type OnboardingExamDate = {
  date: string;
  /** No notice for that year yet: the day the exam usually falls on, labeled as an estimate. */
  estimated: boolean;
  label: string;
  registrationClosed: boolean;
  /** The page it was read from, so the learner can check it; null for an estimate. */
  source: { title: string | null; url: string } | null;
};

/** Confirmed drafts can create goals; targets remain learner choices rather than promises. */
export type UnderstoodGoalView = {
  /**
   * Learn goals only: a whole subject, or one bounded thing whose plan starts on what it asks. The
   * goal keeps the stored card's reading, never one a client sends.
   */
  breadth?: GoalBreadth;
  contentCountry?: GoalContentCountry | null;
  suggested?: SuggestedCountry[];
  countryDependent?: boolean;
  /**
   * An exam the app asks whose it is: the countries its name could belong to, offered first. The
   * goal keeps the stored card's list, never one a client sends.
   */
  examCountries?: string[];
  /** Stored public cutoff only; null when prior research has not found it. */
  cutoff: TargetCutoff | null;
  draft: GoalDraft;
  /** Empty until research has stored notice dates. */
  examDates: OnboardingExamDate[];
  languageAim: LanguageAimView | null;
  /**
   * Language goals not studied for a certificate only: whether the plan leans toward speaking with
   * people. The goal keeps the stored card's value, never one a client sends.
   */
  languageFocus?: LanguageFocus;
  /** The countries a language goal can pick, named in the learner's language; empty for other goals. */
  regionChoices: RegionChoice[];
};

export type UnderstoodSchedule = {
  dailyMinutes: number;
  studyDays: number[] | null;
  studyTime: string | null;
  /** When the learner studies, in their words ("At night, after school"). */
  studyTimeNote: string | null;
};

export type GoalUnderstandingView =
  | { goals: UnderstoodGoalView[]; schedule: UnderstoodSchedule; status: "goals" }
  | { question: string; status: "explain" }
  | { instrument: string; status: "instrument" }
  | { status: "unclear" | "unsafe" };

export const ONBOARDING_DRAFT_STATUSES = ["understanding", "understood", "failed"] as const;

export type DraftSource = { id: string; readStatus: SourceReadStatus; title: string };

/** understanding retains learner edits; goalId identifies the main confirmed goal and generationId follows live progress. */
export type OnboardingDraftView = {
  /**
   * How many more goals the learner's plan follows now: its cap less the active goals they follow,
   * read with this view; null on Plus. Only this many of the card's first goals can start now; the
   * rest need Plus and stay on the draft to start from the learner's goals once one of the card's
   * goals has started and another fits. At 0 none can start: the plan's limit is reached. When
   * `goalId` is set, that goal's setup comes first.
   */
  activeGoalsLeft: number | null;
  /** The run reading the words; null when none is needed (a cached understanding) or none started. */
  generationId: string | null;
  goalId: string | null;
  id: string;
  /** What the learner wants from `sources`; null when they didn't choose or sent none. */
  materialIntent: MaterialIntent | null;
  /** Material sent with the words that can't be read: it no longer names one of the learner's uploads, or holds no text. */
  materialMissing: boolean;
  prompt: string;
  /** The material read with the words, in the order the learner attached it; `title` is "" for pasted text. */
  sources: DraftSource[];
  status: (typeof ONBOARDING_DRAFT_STATUSES)[number];
  /** Counts the learner's today, which a `targetDate` fix must come after. */
  timeZone: string;
  understanding: GoalUnderstandingView | null;
};

export type OnboardingResumeView =
  | { draftId: string; kind: "draft"; prompt: string }
  | { goalId: string; kind: "goal"; title: string }
  | { kind: "today" };

export const ONBOARDING_QUESTIONS = [
  "contentCountry",
  "purpose",
  "role",
  "reason",
  "target",
  "targetDate",
  "followUps",
  "examChoice",
  "level",
  "schedule",
] as const;

export type OnboardingQuestion = (typeof ONBOARDING_QUESTIONS)[number];

/** Buddy choice follows goal questions because it belongs to the learner profile. */
export type OnboardingStep = OnboardingQuestion | ProfileQuestion | "buddy" | "placement" | "plan";

export type OnboardingLibraryCourse = {
  brandSlug: string;
  chapterCount: number;
  courseId: string;
  courseSlug: string;
  title: string;
};

/** Why the goal's date can't be planned as it stands: it's today or earlier, or its exam has no sitting that month. */
export type OnboardingDateProblem =
  | { kind: "passed" | "today" }
  | ({ kind: "noSitting" } & NoSitting);

/**
 * A learn goal's first lesson, picked before the plan: the learner can start it once it's `ready`,
 * and it's `done` once they finished it, which outranks a `ready` the run's stream reports.
 */
export type OnboardingFirstLesson = {
  id: string;
  status: "done" | "ready" | "stopped" | "writing";
  title: string;
};

export type OnboardingView = {
  /** An exam each candidate books their own day for: its date is the day they booked, or none while they haven't booked it yet. */
  bookedExam: boolean;
  /** `defaultCountry` is null for an exam: only the learner's words or pick say whose exam it is. */
  contentCountry: {
    defaultCountry: { code: string; name: string } | null;
    suggested: SuggestedCountry[];
  };
  profile: ProfileQuestionsView;
  /** "passed" and "today" bring the `targetDate` screen back even when answered; "noSitting" until the learner answers it. */
  dateProblem: OnboardingDateProblem | null;
  /** Steps ahead whose answer decides which goal or questions follow: the learner stays on them until it's saved. */
  decidesWhatFollows: OnboardingStep[];
  /** Studies only selected options; empty when the exam offers no choices. `subject` is the saved pick or the option the learner's stated position or answers name, which is taken without asking. */
  examChoices: ExamChoiceView[];
  /** The next sitting's days, the first the plan's default date; null unless the exam has a public calendar, and for a booked exam. */
  examDays: { days: string[]; estimated: boolean } | null;
  /** knownSubjects must send notice names, not display short names. */
  examSubjects: { name: string; shortName: string | null }[];
  /** Null until it's picked, and for goals whose first lesson comes from the plan. */
  firstLesson: OnboardingFirstLesson | null;
  followUps: string[];
  /** Follow via GET /v1/generations/{id}/events; null until the run starts. */
  generationId: string | null;
  goal: GoalView;
  /** Goals created in the same onboarding, which share the day's time. */
  goalIds: string[];
  languageAim: OnboardingLanguageAim | null;
  /** Searched again after all questions; null before then or when no public course fits. */
  libraryCourse: OnboardingLibraryCourse | null;
  /** As the time answers say it, so the time question opens on its wait while the plan can't answer. */
  planReadiness: PlanReadiness;
  /** The learner pressed the reveal's action. Until then resume brings the reveal back, and a reveal an action opened plays its moment. */
  planRevealed: boolean;
  placement: OnboardingPlacement | null;
  /** How long the level question's quick test takes: a language goal's is its level test. */
  quickTestMinutes: number;
  /** Initial choice only; preserve course-page selections and never imply the recommendation guarantees plan coverage. */
  recommendedMinutes: number;
  startsOnRecommended: boolean;
  /** Onboarding screens still ahead, in order, ending with the plan. */
  steps: OnboardingStep[];
  /** The daily times the time question offers, `recommendedMinutes` among them. */
  timeChoices: { minutes: number; split: DaySplit | null }[];
  /**
   * The goal's deck for its waits: `writing` once a run claimed it, so a wait opens on the quiz with
   * its card still coming, and `ready` once its cards can be read. Null when none is coming (a
   * private goal, a failed deck), so a wait opens on its progress.
   */
  warmUp: GoalWarmUp | null;
};

const nullableAnswer = z.string().trim().min(1).max(MAX_ONBOARDING_ANSWER_LENGTH).nullable();

/** Generated iOS clients omit nil fields, so omission must equal an explicit null skipped answer. */
const skippableAnswer = nullableAnswer.default(null);

/** Null skips skippable questions; placement marks completion after finishing, stopping, or opting out. */
export const onboardingAnswerInputSchema = z
  .discriminatedUnion("question", [
    z
      .object({
        country: countryCodeSchema.nullable().default(null),
        question: z.literal("contentCountry"),
      })
      .strict(),
    z.object({ purpose: z.enum(ONBOARDING_PURPOSES), question: z.literal("purpose") }).strict(),
    z
      .object({
        question: z.literal("role"),
        role: skippableAnswer.meta({ description: "The learner's current role" }),
        targetPosition: nullableAnswer
          .optional()
          .meta({ description: "For a career change, the role they're aiming for" }),
        tasks: nullableAnswer
          .optional()
          .meta({ description: "For work, what they use the subject for in their job" }),
      })
      .strict(),
    reasonAnswerSchema,
    z.object({ question: z.literal("target"), target: skippableAnswer }).strict(),
    z
      .object({
        question: z.literal("targetDate"),
        targetDate: z.iso
          .date()
          .nullable()
          .default(null)
          .meta({
            description:
              "The learner's deadline, or null for none: after their today (an earlier one is refused with 422) and at most 3,650 days after it (a later one with 422 TARGET_DATE_OUT_OF_RANGE)",
          }),
      })
      .strict(),
    z
      .object({ answers: z.array(nullableAnswer).max(2), question: z.literal("followUps") })
      .strict(),
    z
      .object({
        choices: z
          .array(examChoicePickSchema)
          .min(1)
          .max(MAX_EXAM_CHOICES)
          .nullable()
          .default(null)
          .meta({
            description:
              "The option the learner takes for each of the exam's choices (`examChoices`); null to decide later, from the plan",
          }),
        question: z.literal("examChoice"),
        timeZone: timeZoneSchema,
      })
      .strict(),
    z
      .object({
        knownSubjects: z
          .array(z.string().trim().min(1).max(MAX_ONBOARDING_ANSWER_LENGTH))
          .max(MAX_KNOWN_SUBJECTS)
          .optional()
          .meta({
            description:
              "For an exam with several subjects: the notice's subjects the learner already knows well, whose basics the plan skips",
          }),
        level: ownLevelSchema.nullable().default(null),
        question: z.literal("level"),
        requestPlacement: z.literal(true).optional(),
      })
      .strict(),
    scheduleAnswerSchema,
    z
      .object({
        attemptId: uuidSchema()
          .optional()
          .meta({ description: "The placement attempt whose first part has finished" }),
        question: z.literal("placement"),
      })
      .strict(),
    z
      .object({
        buddy: learningProfileUpdateSchema.shape.buddy.unwrap(),
        question: z.literal("buddy"),
      })
      .strict(),
    ...profileOnboardingAnswerSchemas,
    z
      .object({
        forever: z
          .boolean()
          .default(false)
          .meta({
            description:
              "Declines every unanswered profile question permanently instead of skipping this onboarding",
          }),
        question: z.literal("skipProfile"),
      })
      .strict(),
  ])
  .meta({ id: "OnboardingAnswerInput" });

export type OnboardingAnswerInput = z.infer<typeof onboardingAnswerInputSchema>;
