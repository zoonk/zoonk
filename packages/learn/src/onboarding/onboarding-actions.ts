import { type EntitlementTier } from "@zoonk/core/entitlements/contract";
import { type GoalCreateInput } from "@zoonk/core/goals/goal-contract";
import { type LanguageLevelTestView } from "@zoonk/core/language/level-test/level-test-contract";
import { type FocusTestView } from "@zoonk/core/learner/placement/focus-test-contract";
import { type PlacementAnswerInput } from "@zoonk/core/learner/placement/placement-contract";
import { type TrueFalseLabels } from "@zoonk/core/library/exams/true-false-labels";
import { type GuestMaterialBound } from "@zoonk/core/library/sources/guest-material-bounds";
import { type MaterialQuestionAnswer } from "@zoonk/core/library/sources/material-question-contract";
import { type SourceReadStatus } from "@zoonk/core/library/sources/source-contract";
import { type LessonVisual } from "@zoonk/core/library/steps/contract/step-contract";
import { type OnboardingMissionsView } from "@zoonk/core/onboarding-missions/onboarding-missions-contract";
import { type PlanPathView } from "@zoonk/core/plans/plan-path-view-contract";
import { type LessonOneHeld } from "@zoonk/core/sessions/next-hold-contract";
import { type GoalNext } from "@zoonk/core/stops/goal-next-contract";
import {
  type GoalUnderstandingInput,
  type OnboardingAnswerInput,
  type OnboardingDraftView,
  type OnboardingFirstLesson,
  type OnboardingView,
} from "@zoonk/core/view-models/onboarding/onboarding-contract";
import { type OnboardingDraftEdit } from "@zoonk/core/view-models/onboarding/onboarding-draft-edit-contract";
import { type BuddyKind } from "@zoonk/utils/buddy";
import { type HelpLimit } from "../_components/help-limit-notice";
import { type FocusTestActions } from "../focus-test/focus-test-actions";
import { type LanguagePlanTestActions } from "../language/level-test/use-language-plan-test";
import { type PlacementTestActions } from "../placement-test/placement-test-actions";
import { type ItemPictureData } from "../questions/item-picture";
import { type OptionSelect } from "../questions/pick-rule";

export type StartUnderstandingOutcome =
  | { draft: OnboardingDraftView; status: "started" }
  | { draft: OnboardingDraftView; status: "startFailed" }
  | { retryAfterSeconds: number; status: "slowDown" }
  | ({ status: "limitReached" } & UsageCap)
  | { status: "needsAccount" }
  | { status: "signUpRequired" }
  /** Only the sent ids that can't be read anymore. */
  | { sourceIds: string[]; status: "materialUnavailable" }
  | { status: "failed" };

export type UnderstandingActions = {
  get: (draftId: string) => Promise<OnboardingDraftView | null>;
  retry: (draftId: string) => Promise<StartUnderstandingOutcome>;
  /** Null when it couldn't be saved. */
  revise: (input: {
    draftId: string;
    edit: OnboardingDraftEdit;
  }) => Promise<
    OnboardingDraftView | Extract<StartUnderstandingOutcome, { status: "limitReached" }> | null
  >;
  start: (
    input: {
      goal: string;
      language: string;
      answering?: GoalUnderstandingInput["answering"];
      replacing?: { draftId: string; goalIds: string[] };
    } & SentMaterial,
  ) => Promise<StartUnderstandingOutcome>;
};

export const GOAL_LIMIT_REASONS = [
  "activeGoals",
  "dailyExplanations",
  "dailyGoals",
  "guest",
  "monthlyExplanations",
  "monthlyGoals",
  /** The company that pays has no room until `availableAt`. */
  "paused",
  "signUpRequired",
  "slowDown",
] as const;

export type GoalLimitReason = (typeof GOAL_LIMIT_REASONS)[number];

const ACCOUNT_REASONS = new Set<GoalLimitReason>(["guest", "signUpRequired"]);

export function needsAccountFor(reason: GoalLimitReason): boolean {
  return ACCOUNT_REASONS.has(reason);
}

/** Why a goal can't start; a cap over the last 30 days also says when more comes back. */
export type GoalLimit = {
  availableAt?: string | null;
  reason: GoalLimitReason;
  /** When this device received the refusal, for one that answers a request just made. */
  receivedAt?: number;
};

export type CreateGoalsOutcome =
  | {
      /** Lesson 1 as just saved; null while it has to be written. */
      firstLesson?: OnboardingFirstLesson | null;
      goalId: string;
      goalIds?: string[];
      /** The onboarding missions after the goals were saved, naming those it finished. */
      onboardingMissions?: OnboardingMissionsView | null;
      status: "created";
    }
  | { status: "failed" }
  | ({ status: "limitReached" } & GoalLimit);

/** An exam's `targetDate` is null while the learner doesn't know it. */
export type OnboardingAnswer = Exclude<OnboardingAnswerInput, { question: "schedule" }>;

/** `refused`: the server won't take that answer as sent; `failed`: it didn't get it, so sending again can work. */
export type AnswerOutcome =
  | {
      onboarding: OnboardingView;
      /** The onboarding missions after the answer, naming those it finished. */
      onboardingMissions: OnboardingMissionsView | null;
      status: "saved";
    }
  | { status: "failed" }
  | { limit: HelpLimit | null; status: "refused" };

export type AttachedSource = { id: string; readStatus: SourceReadStatus; title: string };

/** The material a goal is sent with; the draft keeps it from then on. */
export type SentMaterial = {
  /** The draft the material was added to, whose answered questions still hold. */
  answersFrom?: string;
  materialIntent?: "exam" | "understand";
  sourceIds?: string[];
};

/** `availableAt` is when a cap over the last 30 days gives back its next use. */
export type UsageCap = {
  availableAt?: string | null;
  period: "day" | "rolling30Days" | "total";
  tier: EntitlementTier;
};

/** What a guest's file is past: their pages or text, or `size` before it's sent. */
export type AttachBound = GuestMaterialBound | "size";

export type AttachOutcome =
  | {
      /** Set when the upload was linked to a goal: the onboarding missions it may have finished. */
      onboardingMissions?: OnboardingMissionsView | null;
      source: AttachedSource;
      status: "attached";
    }
  | ({ status: "limitReached" } & UsageCap)
  | { bound: AttachBound; status: "overBound"; title: string }
  | { status: "failed" | "signInRequired" | "slowDown" | "unsupported" };

export type GoalAttachActions = {
  file: (input: { file: File; language: string }) => Promise<AttachOutcome>;
  link: (input: { language: string; url: string }) => Promise<AttachOutcome>;
  /** Null when it couldn't be checked. */
  readStatus: (sourceId: string) => Promise<SourceReadStatus | null>;
  /** `title` names it, such as a paste's first line. */
  text: (input: { language: string; text: string; title?: string }) => Promise<AttachOutcome>;
};

export type MaterialQuestionOutcome =
  | { answer: MaterialQuestionAnswer; status: "answered" }
  | ({ status: "limitReached" } & UsageCap)
  | { status: "failed" | "reading" | "signInRequired" | "slowDown" };

/** Never says which answer is right. `left` and `right` are a match's columns; `select` is how many options to pick. */
export type PlacementQuestion = {
  context: string | null;
  format: "matchPairs" | "multipleChoice" | "order" | "trueFalse";
  image: ItemPictureData | null;
  itemId: string;
  left?: string[] | null;
  options: string[] | null;
  question: string;
  right?: string[] | null;
  select?: OptionSelect | null;
  skillId: string;
  visual: LessonVisual | null;
};

export type PlacementAnswer = PlacementAnswerInput["answer"];

type LearnPlacementTest = Extract<NonNullable<PlanPathView["placementTest"]>, { kind: "learn" }>;

export type PlacementAttemptView = NonNullable<LearnPlacementTest["attempt"]>;

export type PlacementResult = NonNullable<LearnPlacementTest["result"]>;

export type PlacementOutcome =
  | {
      /** The course test, when one is open; null for the Focus test. */
      attempt: PlacementAttemptView | null;
      /** An exam goal's placement is its Focus test; null for other goals. */
      focusTest: FocusTestView | null;
      next: PlacementQuestion | null;
      result: PlacementResult | null;
      status: "ready";
      trueFalseLabels: TrueFalseLabels;
    }
  | { status: "failed" }
  | { attempt?: PlacementAttemptView | null; focusTest: FocusTestView | null; status: "notReady" }
  /** Nothing to ask: no test is open. `result` is the last test's, when one ended. */
  | {
      attempt?: PlacementAttemptView | null;
      result?: PlacementResult | null;
      status: "unavailable";
    }
  /** With an `attempt`, its questions couldn't be written: starting it again retries. */
  | {
      attempt?: PlacementAttemptView | null;
      focusTest?: FocusTestView | null;
      status: "generationFailed";
    };

export type InitialTest =
  | { kind: "language"; view: LanguageLevelTestView }
  | { kind: "placement"; view: PlacementOutcome };

export type RevealedPlan = {
  /** What Start opens: the first set. Null when it can't be read. */
  next: GoalNext | null;
  plan: Pick<PlanPathView, "examDate" | "examDocument" | "notice" | "ready" | "stages">;
};

export type PlanOutcome =
  | (RevealedPlan & {
      /** As in `FirstLessonReply`, once the plan is ready. */
      asking: OnboardingView | null;
      status: "ready";
    })
  | { status: "failed" };

export type FirstLessonReply = Pick<OnboardingView, "firstLesson"> & {
  /** The whole setup, when a question the goal can't be planned without comes before lesson 1. */
  asking: OnboardingView | null;
  hold: LessonOneHeld | null;
};

export type OnboardingActions = {
  readFirstLesson: (goalId: string, tailor: boolean) => Promise<FirstLessonReply>;
  /** `tailor` goes on with every question left, also once lesson 1 was started. */
  answer: (input: {
    goalId: string;
    input: OnboardingAnswer;
    tailor: boolean;
  }) => Promise<AnswerOutcome>;
  attach: GoalAttachActions;
  createGoals: (input: GoalCreateInput) => Promise<CreateGoalsOutcome>;
  /** `fromScratch`: the learner starts with a first lesson instead of a test. */
  finishPlacement: (input: { fromScratch: boolean; goalId: string }) => Promise<boolean>;
  focusTest: (goalId: string) => FocusTestActions;
  getPlan: (goalId: string, tailor: boolean) => Promise<PlanOutcome>;
  languagePlanTest: (goalId: string) => LanguagePlanTestActions;
  placementTest: (goalId: string) => PlacementTestActions;
  askMaterial: (input: {
    language: string;
    question: string;
    sourceIds: string[];
  }) => Promise<MaterialQuestionOutcome>;
  /** Ends onboarding: until it's saved, Learn and resume bring the learner back to the reveal. */
  /** Null when it wasn't saved; the first press can finish an onboarding mission. */
  markPlanRevealed: (
    goalId: string,
  ) => Promise<{ onboardingMissions: OnboardingMissionsView | null } | null>;
  /** The buddy a first goal's guide speaks with, saved before the goal is; false when it wasn't. */
  saveBuddy: (buddy: { kind: BuddyKind; name: string | null }) => Promise<boolean>;
  startOver: (goalIds: string[]) => Promise<void>;
  /** Shows the goal's setup in another language of the app, where the learner left it. */
  switchAppLanguage: (input: { goalId: string; language: string }) => void;
  understanding: UnderstandingActions;
};

export type OnboardingRoutes = {
  focusTest: (goalId: string) => string;
  /** Lesson 1 opened from the goal's setup, which the start counts for. */
  lesson: (input: { goalId: string; lessonId: string }) => string;
  signUp: string;
  today: string;
};

/** Starts a stop and opens it. False only for a failure to show. */
export type OpenStop = (input: { goalId: string; stopKey: string }) => Promise<boolean>;

export type ConfirmedCard = { draft: OnboardingDraftView; goalIds: string[] };

/**
 * Where a goal opens once made: lesson 1, its questions, its setup where it goes on, or its
 * overview after the questions it can't be planned without.
 */
export type GoalOpens =
  | { kind: "lesson"; lessonId: string }
  | { kind: "overview" | "setup" | "tailor" };

export type OnboardingNavigation = {
  /**
   * Drops the pages the browser kept: they were read before this setup changed the goal and its
   * plan, so Learn would open on what they showed.
   */
  refreshPages: () => void;
  /** Replaces the page, so the archived goal's isn't kept in history. */
  replaceSteps: (goalId: string) => void;
  /**
   * Only changes the address, not the screen, so a refresh shows the same draft; null when back to
   * writing.
   */
  showDraft: (draftId: string | null) => void;
  toExplanation: (goalId: string) => void;
  toStart: () => void;
  toGoal: (goalId: string, opens: GoalOpens, card?: ConfirmedCard) => void;
  toTailor: (goalId: string) => void;
  toLearn: () => void;
};
