import { type PlanChangeStatus, type PlanItemKind, type PlanItemStatus } from "@zoonk/db";
import { z } from "zod";
import { type BossTiming } from "../checkpoints/_utils/challenge-reach";
import { type ExamChoiceView } from "../exams/choices/exam-choice-contract";
import { type ExamAreaColorKey } from "../exams/exam-area-colors";
import { type ExamDocument } from "../exams/exam-document";
import { type LanguageActivityType } from "../language/activities/language-activities";
import { type LanguageAimView } from "../language/aims/language-aims";
import { type LanguageFocus } from "../language/aims/language-focus";
import {
  levelTestOutLevelSchema,
  levelTestResultSchema,
} from "../language/level-test/level-test-contract";
import { type FocusTestSummary } from "../learner/placement/focus-test-contract";
import {
  coursePlacementOfferSchema,
  placementAttemptViewSchema,
  placementResultSchema,
} from "../learner/placement/placement-contract";
import { type OwnLevel } from "../learner/placement/placement-steps";
import { type PlanStatus } from "../preparation/plan-status";
import { type WeeklyStudyTime } from "../progress/weekly-study-time-contract";
import { type WeeklyActivity } from "../sessions/brain-power";
import { type WeekDay } from "../sessions/daily-goal";
import { type NotPlannedReason } from "../view-models/syllabus/syllabus-contract";
import { type DeepenCard } from "./deepen-card-contract";
import { type FinishPrecision, type FinishReason } from "./finish-contract";
import { type MockFundingView } from "./mock-funding-contract";
import { type PlanNumbers } from "./numbers-contract";
import { type LearnerPlanOperation, type PlanOperation } from "./plan-contract";
import { type PlanCourseView } from "./plan-course-contract";
import { type PlanChangeQuote } from "./plan-decision-contract";
import { type ToolChoice, type ToolSystem } from "./plan-tools-contract";
import { type PlanEffect } from "./planner/plan-effect";
import {
  type BaseChoice,
  type DifficultyBias,
  type LightWeek,
  type PaceSource,
  type PlanPhaseKind,
  type PracticeBias,
} from "./planner/plan-state";
import { type WeekShape } from "./planner/week-shape";
import { type WrittenPractice } from "./written-practice-contract";

export type NoticeDay = { date: string; estimated: boolean };

export type NoSitting = { closest: string[]; month: string };

export type PlanChangeView = {
  canApply: boolean;
  canUndo: boolean;
  createdAt: string;
  behind: {
    canFocus: boolean;
    coveredAfter: number;
    coveredBefore: number;
    currentMinutes: number;
    measure: "exam" | "goal";
  } | null;
  days: number | null;
  deepen?: DeepenCard;
  effect: PlanEffect | null;
  examDocument: ExamDocument;
  id: string;
  kind: string;
  lessonsSkipped: number;
  officialDate: { date: string; source: string | null } | null;
  operations: PlanOperation[];
  quote: PlanChangeQuote;
  /** Null when the app words the change from `kind`, `operations` and `effect`. */
  reason: string | null;
  seen: boolean;
  source: string;
  status: PlanChangeStatus;
  todaySession: "changed" | "unchanged" | null;
};

export type PlanItemView = {
  chapterId: string | null;
  id: string | null;
  kind: PlanItemKind;
  lessonId: string | null;
  /** The lessons it holds on its day: one written lesson, a share of lessons still to be written, none for other work. */
  lessons: number;
  minutes: number | null;
  requiresPlus: boolean;
  scheduledFor: string | null;
  skillId: string | null;
  status: PlanItemStatus;
  title: string;
  weeklyActivity?: WeeklyActivity;
  writing: boolean;
};

export type PlanUnitCallView = {
  block?: { blockId: string; sessionId: string };
  characterName?: string;
  locked: boolean;
  minutes: number;
  planItemId: string | null;
  scenarioTitle?: string;
  state: "todo" | "done" | "skipped";
};

export type PlanChapterView = {
  chapterId: string | null;
  deeper: boolean;
  far: boolean;
  lessonsDone: number;
  lessonsTotal: number;
  nextDate: string | null;
  plannedLessons: number | null;
  skillId: string | null;
  skills: string[];
  state: "current" | "done" | "upcoming";
  testedOut: boolean;
  title: string;
  unitCall?: PlanUnitCallView;
  writing: boolean;
};

export const SHORT_EXAM_FOCUSES = [
  "mapAndGaps",
  "practice",
  "mockAndPractice",
  "mockAndReview",
  "lightReview",
] as const;

export type ShortExamFocus = (typeof SHORT_EXAM_FOCUSES)[number];

export type ShortPhaseView = { firstDay: number; focus: ShortExamFocus; lastDay: number };

type PlanEndView = { finishedOn: string | null; kind: "finished" };

export type PlanOffer = { effect: PlanEffect; fits: boolean; operations: LearnerPlanOperation[] };

export type PlanPhaseCheckpointView = {
  locked: boolean;
  date: string | null;
  later?: boolean;
  planItemId: string | null;
  precision?: FinishPrecision | null;
  state: "done" | "upcoming";
  when: BossTiming;
};

export type PlanPhaseView = {
  notPlannedReason: NotPlannedReason | null;
  challengeLeftOut: boolean;
  chapterCount: number;
  chapters: PlanChapterView[];
  checkpoint: PlanPhaseCheckpointView | null;
  endDate: string | null;
  hours: number;
  index: number;
  kind: PlanPhaseKind;
  later?: boolean;
  /** Names of its skills the plan leaves out for time while it holds the rest of the phase. */
  leftOut: string[];
  lessonsDone: number;
  lessonsTotal: number;
  milestone: string | null;
  mocks: { count: number; nextDate: string | null; nextPlanItemId?: string };
  /** Empty for exam phases, which the apps name by kind. */
  name: string;
  precision?: FinishPrecision | null;
  short: ShortPhaseView | null;
  startDate: string | null;
  state: "current" | "done" | "leftOut" | "unfinished" | "upcoming";
};

export type PlanDayView = {
  study: Omit<WeekDay, "date"> & { date: string };
  date: string;
  items: PlanItemView[];
  minutes: number;
  mockFunding: MockFundingView | null;
  state: "done" | "missed" | "rest" | "today" | "upcoming";
};

export type PlanToolView = {
  choice: ToolChoice | null;
  essential: boolean;
  later: boolean;
  name: string;
  system: ToolSystem | null;
};

export type PlanBaseView = {
  area: string;
  choice: BaseChoice;
  choices: BaseChoice[];
  minutes: { deep: number; essential: number; quick: number };
  name: string;
  neededFor: string[];
  skillId: string;
  studied: boolean;
};

export type PlanBasesView = { daysLeft: number | null; items: PlanBaseView[]; knownCount: number };

export type MockScheduleView = {
  count: number;
  everyWeeks: number | null;
  nextDate: string;
  weekday: number | null;
};

const placementRowShape = {
  estimatedMinutes: z.number().int().nonnegative(),
  state: z.enum(["start", "continue", "result"]),
};

export const planPlacementTestSchema = z
  .discriminatedUnion("kind", [
    z.object({
      ...placementRowShape,
      attempt: placementAttemptViewSchema.nullable(),
      kind: z.literal("learn"),
      offer: coursePlacementOfferSchema.nullable(),
      result: placementResultSchema.nullable(),
    }),
    z.object({
      ...placementRowShape,
      answered: z.int().nonnegative().optional(),
      attempt: placementAttemptViewSchema.nullable(),
      kind: z.literal("language"),
      nextTestOutLevel: levelTestOutLevelSchema.nullable(),
      result: levelTestResultSchema.nullable(),
      total: z.int().positive().optional(),
    }),
  ])
  .meta({ id: "PlanPlacementTest" });

/** everything: the minutes fit the selected curriculum by the goal's date; focus: capped at 4 hours, they prioritize the most important material. */
export type SuggestedDailyTime = { kind: "everything" | "focus"; minutes: number };

export type PlanView = {
  /** `callsRequirePlus`: language goals only, whether the plan's calls need a subscription. */
  access: { callsRequirePlus?: boolean; mocksRequirePlus: boolean };
  areas: {
    colorKey: ExamAreaColorKey | null;
    focusPart: string | null;
    focused: boolean;
    name: string;
    partOf: string | null;
    pastBasics: boolean;
    reduced: boolean;
    skillCount: number;
    skipped: boolean;
  }[];
  bases: PlanBasesView | null;
  changes: PlanChangeView[];
  course: PlanCourseView | null;
  currentPhase: number | null;
  estimate: {
    endDate: string | null;
    finishReason?: FinishReason | null;
    fullCourseEndDate: string | null;
    pace: { factor: number; source: PaceSource } | null;
    precision?: FinishPrecision | null;
    remainingHours: number;
    totalHours: number;
  };
  numbers: PlanNumbers | null;
  examChoices: ExamChoiceView[];
  examDocument: ExamDocument;
  feasibility: {
    coreFits: boolean;
    coveredShare: number;
    deadline: string | null;
    deepensMostAsked: boolean;
    fits: boolean;
    measure: "exam" | "goal";
    timeCovers: boolean;
  } | null;
  end: PlanEndView | null;
  /** An exam goal's Focus test, for the plan's row and the reveal; null for other goals. */
  focusTest: FocusTestSummary | null;
  goalId: string;
  /** Language goals only: the level the course goes up to and the aims to change it to. */
  languageAim: LanguageAimView | null;
  /**
   * Language goals not studied for a certificate only: whether the plan leans toward speaking with
   * people, which `setLanguageFocus` changes; null for other goals.
   */
  languageFocus?: LanguageFocus | null;
  notice: "reading" | "usual" | null;
  ownLevel: OwnLevel | null;
  hasNotice?: boolean;
  extraOffer?: (PlanOffer & { canApply: boolean; lessons: number }) | null;
  fitOffer: (PlanOffer & { canApply: boolean }) | null;
  fundedMocks: (PlanItemView & { id: string })[];
  pendingRedos?: { date: string | null; id: string; lessonId: string; lessonTitle: string }[];
  phases: PlanPhaseView[];
  placementTest?: z.infer<typeof planPlacementTestSchema> | null;
  planId: string;
  ready: boolean;
  shortPlan: { days: number; mockDate: string | null } | null;
  schedule: {
    dailyMinutes: number;
    dailyTimes: number[];
    fullCourse: boolean;
    lightWeeks: LightWeek[];
    mocks: MockScheduleView | null;
    studyDays: number;
    noticeDay: NoticeDay | null;
    noSitting: NoSitting | null;
    nextSitting: string | null;
    targetDate: string | null;
    targetDateEstimated: boolean;
    targetDateNamedMonth: boolean;
    /** Sunday first; 0 for rest days. */
    weekdayMinutes: number[];
    shape: WeekShape;
  };
  status: PlanStatus | null;
  suggestedTime: SuggestedDailyTime | null;
  steering: {
    difficultyBias: DifficultyBias;
    lessonsStudied: number;
    practiceBias: PracticeBias;
    skippedActivities: LanguageActivityType[];
  };
  tools: PlanToolView[];
  week: { days: PlanDayView[]; endDate: string; startDate: string };
  weekTime: WeeklyStudyTime;
  writtenPractice: WrittenPractice | null;
};
