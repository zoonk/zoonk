import { type ProfileQuestion } from "@zoonk/db/enums";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import {
  type ExamChoiceView,
  examChoicePickSchema,
} from "../../exams/choices/exam-choice-contract";
import { type ExamWorth } from "../../exams/exam-worth-contract";
import { type SuggestedCountry, countryCodeSchema } from "../../goals/country-contract";
import {
  type GoalClarification,
  MAX_CLARIFICATION_ANSWER_LENGTH,
} from "../../goals/goal-clarifications";
import { type GoalView } from "../../goals/goal-contract";
import { MAX_GOAL_PROMPT_LENGTH, MAX_GOAL_SOURCES } from "../../goals/goal-input-limits";
import { type InstrumentChoice } from "../../goals/instrument-choice-contract";
import { reasonAnswerSchema } from "../../language/aims/language-aim-schemas";
import { type OnboardingLanguageAim } from "../../language/aims/language-aims";
import { answerTimeZoneSchema as timeZoneSchema } from "../../learner/contract";
import { statedLevelSchema } from "../../learner/placement/placement-contract";
import { type LessonIcon } from "../../library/icons/lesson-icon-contract";
import { type SourceReadStatus } from "../../library/sources/source-contract";
import { type NoSitting } from "../../plans/plan-view-contract";
import { learningProfileUpdateSchema } from "../../profile/learning-profile-contract";
import { profileOnboardingAnswerSchemas } from "../../profile/questions/profile-onboarding-contract";
import { type ProfileQuestionsView } from "../../profile/questions/profile-question-contract";
import { type DraftOpening } from "./draft-opening-contract";
import { learnerLanguageSchema } from "./learner-language-schema";
import { type OnboardingGuide } from "./onboarding-guide-contract";
import { MAX_ONBOARDING_ANSWER_LENGTH } from "./onboarding-limits";
import { type OnboardingPlacement } from "./onboarding-placement-contract";
import { type GoalUnderstandingView } from "./understood-goal-contract";

export type {
  GoalUnderstandingView,
  OnboardingExamDate,
  UnderstoodGoalView,
} from "./understood-goal-contract";

const MAX_KNOWN_SUBJECTS = 40;
const MAX_EXAM_CHOICES = 5;

export const MATERIAL_INTENTS = ["exam", "understand"] as const;

export type MaterialIntent = (typeof MATERIAL_INTENTS)[number];

export const goalUnderstandingInputSchema = z
  .object({
    answering: z
      .strictObject({
        answer: z.string().trim().min(1).max(MAX_CLARIFICATION_ANSWER_LENGTH),
        draftId: uuidSchema(),
        turn: z
          .int()
          .nonnegative()
          .optional()
          .meta({
            description:
              "Zero-based index of an earlier answer to change, discarding later answers. Omitted for the pending question.",
          }),
      })
      .meta({
        description:
          "Answers a question on the learner's current draft. The original words and material come from that draft.",
        id: "GoalClarificationAnswer",
      })
      .optional(),
    answersFrom: uuidSchema()
      .optional()
      .meta({
        description:
          "The learner's draft of these same words whose answered questions are read again with them, so material added after an answer keeps it. Ignored when its words differ or the draft is gone",
      }),
    goal: z
      .string()
      .trim()
      .min(1)
      .max(MAX_GOAL_PROMPT_LENGTH)
      .meta({ description: "What the learner wants to achieve, in their own words" }),
    language: learnerLanguageSchema.meta({
      description: "The learner's language, for titles and notes",
    }),
    materialIntent: z
      .enum(MATERIAL_INTENTS)
      .optional()
      .meta({
        description:
          "What the learner wants from the material in `sourceIds`: `exam` to prepare for a test on it, `understand` to learn what it covers. Left out when they didn't choose; refused without `sourceIds`",
      }),
    replacing: z
      .object({ draftId: uuidSchema(), goalIds: z.array(uuidSchema()).min(1) })
      .meta({
        description:
          "The confirmed draft and its complete set of goals to archive only if this reading is admitted.",
        id: "SetupReplacement",
      })
      .optional(),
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
  .refine((input) => !input.answering || !input.replacing, {
    error: "An answer cannot replace a confirmed setup",
  })
  .refine((input) => !input.materialIntent || Boolean(input.sourceIds?.length), {
    error: "A material intent needs the material in sourceIds",
    path: ["materialIntent"],
  })
  .meta({ id: "GoalUnderstandingInput" });

export type GoalUnderstandingInput = z.infer<typeof goalUnderstandingInputSchema>;

export const ONBOARDING_DRAFT_STATUSES = ["understanding", "understood", "failed"] as const;

export type DraftSource = { id: string; readStatus: SourceReadStatus; title: string };

export const startMaterialInputSchema = z
  .strictObject({
    revision: uuidSchema()
      .nullable()
      .meta({
        description: "Revision returned by the last read or save, null before the first save",
      }),
    sourceIds: z
      .array(uuidSchema())
      .max(MAX_GOAL_SOURCES)
      .meta({ description: "The learner's uploads in order. An empty list clears the material" }),
  })
  .meta({ id: "StartMaterialInput" });

export type StartMaterialInput = z.infer<typeof startMaterialInputSchema>;
export type StartMaterial = { revision: string | null; sources: DraftSource[] };

/** understanding retains learner edits; goalId identifies the main confirmed goal and generationId follows live progress. */
export type OnboardingDraftView = DraftOpening & {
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
  clarifications?: GoalClarification[];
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
  "reason",
  "target",
  "targetDate",
  "examChoice",
  "level",
] as const;

export type OnboardingQuestion = (typeof ONBOARDING_QUESTIONS)[number];

/** Buddy choice follows goal questions because it belongs to the learner profile. */
export type OnboardingStep = OnboardingQuestion | ProfileQuestion | "buddy" | "placement" | "plan";

/** Why the goal's date can't be planned as it stands: it's today or earlier, or its exam has no sitting that month. */
export type OnboardingDateProblem =
  | { kind: "passed" | "today" }
  | ({ kind: "noSitting" } & NoSitting);

/**
 * The goal's first lesson: the learner can start it once it's `ready`, and it's `done` once they
 * finished it, which outranks a `ready` the run's stream reports.
 */
export type OnboardingFirstLesson = {
  id: string;
  line: string | null;
  minutes: number;
  picture: LessonIcon | null;
  status: "done" | "ready" | "stopped" | "writing";
  title: string;
};

export type OnboardingView = {
  /** An exam each candidate books their own day for: its date is the day they booked, or none while they haven't booked it yet. */
  bookedExam: boolean;
  canTailor: boolean;
  /** `defaultCountry` is null for an exam: only the learner's words or pick say whose exam it is. */
  contentCountry: {
    defaultCountry: { code: string; name: string } | null;
    picked: { code: string; name: string } | null;
    suggested: SuggestedCountry[];
  };
  profile: ProfileQuestionsView;
  /** "noSitting" until the learner answers it. A date that passed or is today brings `targetDate` back too, with no problem named: released apps hide "Another date" when one is. */
  dateProblem: OnboardingDateProblem | null;
  /** Steps ahead whose answer decides which goal or questions follow: the learner stays on them until it's saved. */
  decidesWhatFollows: OnboardingStep[];
  /** Studies only selected options; empty when the exam offers no choices. `subject` is the saved pick or the option the learner's stated position or answers name, which is taken without asking. Which of the exam's jobs, phases or papers is theirs comes first, named after the exam, when several were read and nothing said which. */
  examChoices: ExamChoiceView[];
  /** The next sitting's days, the first the plan's default date, and the first day of each open sitting to pick from when there are several; null unless the exam has a public calendar, and for a booked exam. */
  examDays: { choices: string[]; days: string[]; estimated: boolean } | null;
  /** The jobs a selection fills that are known here, for the position's question to list; empty for other exams. */
  examJobs: string[];
  /** knownSubjects must send notice names, not display short names. */
  examSubjects: { name: string; shortName: string | null }[];
  examWorth: ExamWorth;
  firstLesson: OnboardingFirstLesson | null;
  /** Follow via GET /v1/generations/{id}/events; null until the run starts. */
  generationId: string | null;
  goal: GoalView;
  goalIds: string[];
  guide: OnboardingGuide;
  /** What the goal teaches to play; null for other goals. */
  instrument: InstrumentChoice | null;
  languageAim: OnboardingLanguageAim | null;
  /** As the time answers say it, so the time question opens on its wait while the plan can't answer. */
  planReadiness: { ready: boolean; readingNotice: boolean };
  /** The learner pressed the reveal's action. Until then resume brings the reveal back, and a reveal an action opened plays its moment. */
  planRevealed: boolean;
  placement: OnboardingPlacement | null;
  /** How long the level question's quick test takes: a language goal's is its level test. */
  quickTestMinutes: number;
  /** Steps in `steps` the goal can't be planned without: no Skip, and lesson 1 and the plan wait for them. */
  required: OnboardingStep[];
  steps: OnboardingStep[];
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
        level: z.enum(statedLevelSchema.options).nullable().default(null),
        question: z.literal("level"),
        requestPlacement: z.literal(true).optional(),
      })
      .strict(),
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
    z
      .object({ question: z.literal("questionsLater") })
      .strict()
      .meta({
        description:
          "The learner goes to lesson 1 before the questions that shape the plan: the plan is built from what the goal already says, and answering one of them later takes this back. Required questions stay",
      }),
  ])
  .meta({ id: "PathOnboardingAnswerInput" });

export type OnboardingAnswerInput = z.infer<typeof onboardingAnswerInputSchema>;
