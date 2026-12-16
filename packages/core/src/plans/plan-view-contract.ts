import { type LanguageFocus } from "@zoonk/utils/language-focus";
import { z } from "zod";
import { type ExamChoiceView } from "../exams/choices/exam-choice-contract";
import { type ExamAreaColorKey } from "../exams/exam-area-colors";
import { type ExamDocument } from "../exams/exam-document";
import { type LanguageActivityType } from "../language/activities/language-activities";
import { type LanguageAimView } from "../language/aims/language-aims";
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
import { type DeepenCard } from "./deepen-card-contract";
import {
  type DifficultyBias,
  type MockCadence,
  type PracticeAmount,
} from "./path/plan-state";
import { type PlanCourseView } from "./plan-course-contract";
import { type PathChangeView } from "./plan-path-view-contract";
import { type ToolChoice, type ToolSystem } from "./plan-tools-contract";
import { type WrittenPractice } from "./written-practice-contract";

export type PlanChangeView = PathChangeView & { deepen?: DeepenCard; examDocument: ExamDocument };

export type NoticeDay = { date: string; dayNumber?: number; estimated: boolean };

export type NoSitting = { closest: string[]; month: string };

export type PlanUnitCallView = {
  block?: { blockId: string; sessionId: string };
  characterName?: string;
  locked: boolean;
  minutes: number;
  planItemId: string | null;
  scenarioTitle?: string;
  state: "todo" | "done" | "skipped";
};

export type PlanToolView = {
  choice: ToolChoice | null;
  essential: boolean;
  later: boolean;
  name: string;
  system: ToolSystem | null;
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

export type PlanView = {
  buddyProposals?: PlanChangeView[];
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
  course: PlanCourseView | null;
  examChoices: ExamChoiceView[];
  examDocument: ExamDocument;
  /** An exam goal's Focus test, for the plan's row and the reveal; null for other goals. */
  focusTest: FocusTestSummary | null;
  goalId: string;
  /** Language goals only: the level the course goes up to and the aims to change it to. */
  languageAim: LanguageAimView | null;
  languageFocus?: LanguageFocus | null;
  notice: "reading" | "usual" | null;
  ownLevel: OwnLevel | null;
  hasNotice?: boolean;
  placementTest?: z.infer<typeof planPlacementTestSchema> | null;
  planId: string;
  ready: boolean;
  steering: {
    difficultyBias: DifficultyBias;
    lessonsStudied: number;
    /**
     * Exam goals only: when mock exams come on their own, and the ones the learner dated, each due
     * from its day until it's taken or skipped.
     */
    mocks: { cadence: MockCadence; turns: { day: number | null; from: string }[] } | null;
    /** The practice that closes sets, as it holds today, and the last day a dated choice holds. */
    practice: { amount: PracticeAmount; until: string | null };
    /** Whether the daily review is off today, and the last day a dated choice holds. */
    review: { off: boolean; until: string | null };
    skippedActivities: LanguageActivityType[];
  };
  tools: PlanToolView[];
  writtenPractice: WrittenPractice | null;
};
