"use client";

import { type SuggestedGoalView } from "@zoonk/core/goals/suggestions/suggested-goal-contract";
import {
  type MemoryInsightAnswerInput,
  type MemoryInsightView,
} from "@zoonk/core/memory/memory-contract";
import { type GoalStop } from "@zoonk/core/sets/set-contract";
import { type GoalTodayView } from "@zoonk/core/view-models/today/get-today";
import { createContext, use } from "react";
import { type StopOpen } from "../_components/stop-row";
import { type LearnBuddy } from "../buddies/use-buddy-name";
import { type MissionLinks } from "../missions/mission-links";
import { type LessonReadiness } from "../session/session-types";
import { type NextCourse, type NextLevel } from "../session/story/story-next-level";

/** The change an exam choice made to the plan, as far as Today needs it to undo it. */
export type ExamChoiceChange = { canUndo: boolean; id: string };

/**
 * Each action resolves to whether it worked, or what it saved. One that stops because the learner
 * left (another page or goal) resolves true: it has nothing to report, even when they come back.
 */
/** A stop of the set Today shows, with that set's id, which starting or skipping it sends. */
type ShownStop = { setId: string; stop: GoalStop };

export type TodayActions = {
  /** Starts the next level of a finished goal and opens it. */
  acceptNextLevel: (offer: NextLevel) => Promise<boolean>;
  /** The insight as it stands after the answer; null when it wasn't saved. */
  answerInsight: (
    input: MemoryInsightAnswerInput & { insightId: string },
  ) => Promise<MemoryInsightView | null>;
  answerSuggestedGoal: (input: {
    status: "accepted" | "dismissed";
    suggestion: SuggestedGoalView;
  }) => Promise<boolean>;
  /** Today reads itself again once the goal is archived, and shows the learner's next goal. */
  archiveGoal: () => Promise<boolean>;
  /** Null when it wasn't saved. */
  chooseExamOption: (input: {
    group: string;
    subjects: string[];
  }) => Promise<{ change: ExamChoiceChange | null } | null>;
  completedLessonsHref: string;
  courseHref: (course: NextCourse) => string;
  dismissFocusTest: () => Promise<boolean>;
  examHref: string;
  /** After the exam's day: goes on with the lessons left. */
  keepStudying: () => Promise<boolean>;
  missionLinks: MissionLinks;
  mistakesHref: string;
  /** A written lesson opens its page at once; any other stop starts first. */
  open: (shown: ShownStop) => StopOpen;
  /** Asks for what's next to be prepared, when nobody is preparing it. */
  prepare: () => Promise<boolean>;
  readLesson: (lessonId: string) => Promise<LessonReadiness | null>;
  /** Reads Today again only when the plan changed since it was read. */
  refresh: () => unknown;
  reread: () => void;
  /** Starts the goal's stopped rebuild again; resolves to whether it started. */
  retryRebuild: () => Promise<boolean>;
  savedLessonsHref: string;
  skip: (shown: ShownStop) => Promise<boolean>;
  /** Starts the Focus test and opens its first question; false when it didn't start. */
  startFocusTest: () => Promise<boolean>;
  undoExamChoice: (changeId: string) => Promise<boolean>;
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

/** The lessons the plan still has once its exam is over. */

type TodayScreenValue = {
  actions: TodayActions;
  buddy: LearnBuddy | null;
  /** The exam's day passed and the learner hasn't said whether they go on. */
  examOver: boolean;
  notices: TodayHostNotices;
  /** The next lessons are being made ready now; false once that takes too long to wait for. */
  preparing: boolean;
  today: GoalTodayView;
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
