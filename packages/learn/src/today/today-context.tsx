"use client";

import { type SuggestedGoalView } from "@zoonk/core/goals/suggestions/suggested-goal-contract";
import {
  type MemoryInsightAnswerInput,
  type MemoryInsightView,
} from "@zoonk/core/memory/memory-contract";
import { type PlanOperation } from "@zoonk/core/plans/plan-contract";
import { type PlanChangeAnswer } from "@zoonk/core/plans/plan-decision-contract";
import { type PathChangeView } from "@zoonk/core/plans/plan-path-view-contract";
import { type PlanChangeView } from "@zoonk/core/plans/plan-view-contract";
import { type TodayView } from "@zoonk/core/view-models/today/get-today-view";
import { createContext, use } from "react";
import { type TestOutStart } from "../_components/test-out-start-link";
import { type LearnBuddy } from "../buddies/use-buddy-name";
import { type MissionLinks, type MissionsDay } from "../missions/mission-links";
import { type DayStep, type LessonReadiness } from "../session/session-types";

/**
 * `continueSession` and `openBlock` resolve to false when they couldn't open; every other action to
 * whether it was saved, or what it saved. One that stops because the learner left (another page, goal
 * or day) resolves true: it has nothing to report, even when they come back.
 */
export type TodayActions = {
  addExtraTime: () => Promise<boolean>;
  /** Today reads itself again once the goal is archived, and shows the learner's next goal. */
  archiveGoal: () => Promise<boolean>;
  /** The insight as it stands after the answer; null when it wasn't saved. */
  answerInsight: (
    input: MemoryInsightAnswerInput & { insightId: string },
  ) => Promise<MemoryInsightView | null>;
  answerSuggestedGoal: (input: {
    status: "accepted" | "dismissed";
    suggestion: SuggestedGoalView;
  }) => Promise<boolean>;
  buddyHref: string;
  catchUp: () => Promise<boolean>;
  challengeHref: (planItemId: string) => string;
  changePlan: (operations: PlanOperation[]) => Promise<PathChangeView | null>;
  chooseExamOption: (input: {
    group: string;
    subjects: string[];
  }) => Promise<PathChangeView | null>;
  adjustTimeHref: string;
  chooseFocusHref: string;
  completedLessonsHref: string;
  savedLessonsHref: string;
  studyEverythingHref: string;
  /**
   * A link for a step whose page opens it without writing (a language call); null for every other
   * step, and while opening the day would update it.
   */
  continueHref: string | null;
  continueSession: () => Promise<boolean>;
  /**
   * Resolves to the change as it stands after the answer, `stale` when it was out of date (Today
   * reads itself again), or null when it wasn't saved.
   */
  decidePlanChange: (answer: PlanChangeAnswer) => Promise<PlanChangeView | "stale" | null>;
  dismissFocusTest: () => Promise<boolean>;
  /** The standalone player for a lesson finished today, never its block in the session. */
  lessonHref: (block: DayStep) => string | null;
  lessonAgainHref: (lessonId: string) => string;
  missionLinks: MissionLinks;
  openBlock: (step: DayStep) => Promise<boolean>;
  setBlockSkipped?: (step: DayStep) => Promise<void>;
  /** Asks for the day's lessons nobody is outlining yet; resolves once the next read says they're coming. */
  prepareLessons: () => Promise<boolean>;
  mistakesHref: string;
  readLesson: (lessonId: string) => Promise<LessonReadiness | null>;
  reread: () => void;
  /** Starts the goal's stopped rebuild again; resolves to whether it started. */
  retryRebuild: () => Promise<boolean>;
  /** Reads the day again only when the plan changed since it was read. */
  refresh: () => unknown;
  /** Starts the Focus test and opens its first question; false when it didn't start. */
  startFocusTest: () => Promise<boolean>;
  startTestOut: (chapterId: string) => Promise<TestOutStart>;
  examHref: string;
  plusHref: string;
  summaryHref: string;
  /** The week's summary, behind Today's standing row. */
  weekSummaryHref: string;
};

/** Today shows the one notice its read picked (`today.notice`), so the host passes every one it has. */
export type TodayHostNotices = {
  practice: React.ReactNode | null;
  sourceChange: React.ReactNode | null;
  uploadRequest: React.ReactNode | null;
};

export const NO_TODAY_HOST_NOTICES: TodayHostNotices = {
  practice: null,
  sourceChange: null,
  uploadRequest: null,
};

type TodayScreenValue = {
  actions: TodayActions;
  buddy: LearnBuddy | null;
  /** The positions of the blocks the learner can't start until more free lessons come back. */
  capped: ReadonlySet<number>;
  missions: MissionsDay | null;
  notices: TodayHostNotices;
  planEnd: string | null;
  today: TodayView;
  writingStalled: boolean;
};

const TodayScreenContext = createContext<TodayScreenValue | null>(null);

export function TodayScreenProvider({
  children,
  value,
}: {
  children: React.ReactNode;
  value: TodayScreenValue;
}) {
  return <TodayScreenContext value={value}>{children}</TodayScreenContext>;
}

export function useTodayScreen(): TodayScreenValue {
  const value = use(TodayScreenContext);

  if (!value) {
    throw new Error("Today components must be used within TodayScreen");
  }

  return value;
}
