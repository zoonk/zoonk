"use client";

import { type GoalStop } from "@zoonk/core/stops/goal-next-contract";
import { type GoalLearnView } from "@zoonk/core/view-models/learn/get-learn";
import { type PickedStage } from "@zoonk/core/view-models/learn/learn-contract";
import { createContext, use } from "react";
import { type StopOpen } from "../_components/stop-row";
import { type LearnBuddy } from "../buddies/use-buddy-name";
import { type MissionLinks } from "../missions/mission-links";
import { type PageMissionLinks } from "../missions/page-mission-links";
import { type LessonReadiness } from "../session/session-types";
import { type StartStop } from "../session/set-stops";
import { type NextCourse, type NextLevel } from "../session/story/story-next-level";
import { type ReadWeeklyRecap } from "../week/use-weekly-recap";

/** The change an exam choice made to the plan, as far as Learn needs it to undo it. */
export type ExamChoiceChange = { canUndo: boolean; id: string };

/**
 * Each action resolves to whether it worked, or what it saved. One that stops because the learner
 * left (another page or goal) resolves true: it has nothing to report, even when they come back.
 */
export type HomeActions = {
  /** Starts the next level of a finished goal and opens it. */
  acceptNextLevel: (offer: NextLevel) => Promise<boolean>;
  /** Puts back on the plan every lesson that left it as known together with the stop's. */
  addBack: (stopKey: string) => Promise<boolean>;
  /** Null when it wasn't saved. */
  chooseExamOption: (input: {
    group: string;
    subjects: string[];
  }) => Promise<{ change: ExamChoiceChange | null } | null>;
  collectionHref: string;
  courseHref: (course: NextCourse) => string;
  dismissFocusTest: () => Promise<boolean>;
  /** Left out on a site without an Energy page. */
  energyHref?: string;
  examHref: string;
  /** The Trickster's intro, or his result once he was fought. */
  fightHref: (planItemId: string) => string;
  /** After the exam's day: goes on with the lessons left. */
  keepStudying: () => Promise<boolean>;
  lessonAgainHref: (lessonId: string) => string;
  missionLinks: MissionLinks;
  newGoalHref: string;
  pageMission: PageMissionLinks;
  /** A written lesson opens its page at once; any other stop starts first. */
  open: (stop: GoalStop) => StopOpen;
  /** Shows a stage on this page, at its address. */
  openStage: (stageId: number | null) => void;
  /** Asks for what's next to be prepared, when nobody is preparing it. */
  prepare: () => Promise<boolean>;
  readLesson: (lessonId: string) => Promise<LessonReadiness | null>;
  readWeeklyRecap?: ReadWeeklyRecap;
  /** Reads Learn again only when the plan changed since it was read. */
  refresh: () => unknown;
  reread: () => void;
  /** Starts the goal's stopped rebuild again; resolves to whether it started. */
  retryRebuild: () => Promise<boolean>;
  /** With `topic`, takes every lesson left on the stop's topic off the plan. */
  skip: (stop: GoalStop, scope?: "topic") => Promise<boolean>;
  /** Another stage's address; null for the learner's own, which is Learn itself. */
  stageHref: (stageId: number | null) => string;
  /** Gets a stage ready before it's opened. */
  readStageAhead: (stageId: number) => unknown;
  /** Starts the Focus test and opens its first question; false when it didn't start. */
  startFocusTest: () => Promise<boolean>;
  startStop: StartStop;
  undoExamChoice: (changeId: string) => Promise<boolean>;
};

/** Learn shows the one row its read picked (`quiet`), so the host passes those only it can draw. */
export type HomeHostRows = { pronunciation: React.ReactNode; uploadRequest: React.ReactNode };

/** Another stage than the learner's; `view` is null while it's still on its way. */
export type HomePickedStage = { id: number; view: PickedStage | null };

type HomeValue = {
  actions: HomeActions;
  buddy: LearnBuddy | null;
  hostRows: HomeHostRows;
  learn: GoalLearnView;
  /** Whose Learn it is. Null where the host doesn't say. */
  person: { image: string | null; name: string } | null;
  /** Learn is being read again after something the learner did. */
  rereading: boolean;
};

export const HomeContext = createContext<HomeValue | null>(null);

export function useHome(): HomeValue {
  const value = use(HomeContext);

  if (!value) {
    throw new Error("Learn's parts must be used within HomeScreen");
  }

  return value;
}
