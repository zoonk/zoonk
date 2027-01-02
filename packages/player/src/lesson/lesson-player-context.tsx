"use client";

import { type TrackEvent } from "@zoonk/core/analytics/events";
import { type ReaderScriptView } from "@zoonk/core/language/reading-script/reading-script-contract";
import { type LibraryLessonCompletion } from "@zoonk/core/lesson-player/contract";
import { type LearnBuddy } from "@zoonk/learn/buddies/use-buddy-name";
import { type Recording } from "@zoonk/learn/speech/use-voice-recorder";
import { type ComponentType, type ReactNode, createContext, use } from "react";
import { type PlayerLinkComponent } from "../player-context";
import { type PictureCorner } from "./_utils/picture-place";
import { type LessonScreen } from "./lesson-player-screen";
import { type LessonPlayerState } from "./lesson-player-state";
import {
  type LessonPlayerAdapters,
  type LessonPlayerAnswer,
  type LessonPlayerCompletionState,
  type LessonPlayerRoutes,
  type LessonStepResult,
  type PlayableLibraryLesson,
  type PlayableLibraryStep,
} from "./lesson-player-types";
import { type StepOf } from "./steps/lesson-step-view-props";
import { type ExampleLines } from "./use-example-lines";

export type LessonPlayerActions = {
  acceptRecording?: (stepId: string, result: LessonStepResult, retry: boolean) => void;
  check: () => void;
  continue: () => void;
  /** "I said it right" on the wrong spoken take the screen shows. */
  disputeSpokenAnswer: (stepId: string) => void;
  uploadSketch?: (input: {
    file: File;
    stepId: string;
    reopened?: string;
  }) => Promise<string | null>;
  deferPractice?: (stepId: string) => void;
  dontKnow: (stepId: string) => void;
  finishDrawnPlay: (stepId: string) => void;
  /** Any press or key in the player: a canvas can hold work it hasn't reported yet. */
  engage: () => void;
  explainFirst: () => void;
  goBack: () => void;
  hintShown: (stepId: string, shown?: number) => void;
  knowThis: () => void;
  missDrawnTry: (stepId: string) => void;
  pickScreen: (stepId: string) => void;
  /** Undoes the skip the notice names and turns that kind of question back on for today. */
  restoreSkipped: () => void;
  retryCompletion: () => void;
  retryStart: () => void;
  selectAnswer: (stepId: string, answer: LessonPlayerAnswer | null) => void;
  /** Applies to every lesson today without changing the plan. */
  skipWriting: () => void;
  /** Leaves out speaking screens the learner can't answer while they can't talk, with a way to undo it. */
  skipSpeaking: (stepIds: string[], options: { opening: boolean }) => void;
  skipSteps: (stepIds: string[]) => void;
  /** `waits`: more edits follow in a row, so the server can get the latest a little later. */
  editPractice?: (stepId: string, key: string, value: string, waits?: boolean) => void;
  startPractice: () => void;
  startRecording: () => void;
  /** Hands back a missed answer the learner fixes themselves, its verdict put away. */
  tryAgain: () => void;
  submitSpokenAnswer: (input: {
    attemptId: string;
    audio: Blob;
    durationMs: number;
    micStartupMs?: number;
    stepId: string;
  }) => void;
};

export type LessonCompletionSlotProps = {
  completion: LessonPlayerCompletionState;
  correctCount: number;
  incorrectCount: number;
  /** Saves "Not now" on the lesson's offer to check the learner's level; resolves whether it saved. */
  onDismissOffer: () => Promise<boolean>;
  onRetry: () => void;
};

export type LessonEndSlotProps = LessonCompletionSlotProps & { soundsEnabled: boolean };

type LessonReportTarget = { contentId: string; contentKind: "step" };

export type LessonPlayerSlots = {
  /** Under the list of a company's lesson's steps at a desk, and under its first screen without one. */
  asideEnd?: ReactNode;
  completion?: (props: LessonEndSlotProps) => ReactNode;
  /** The host's own end keeps the lesson's header instead of telling the lesson's story. */
  completionKeepsHeader?: boolean;
  /** The host's providers around the lesson's story: where it marks, links and plays from. */
  completionProviders?: (story: ReactNode, soundsEnabled: boolean) => ReactNode;
  /**
   * The host's end titles the screen with the lesson's own name, so the header keeps that name for
   * screen readers only while the end shows.
   */
  completionTitled?: boolean;
  /** The lesson end's bar, in place of its links to the next lesson. */
  completionActions?: (props: LessonCompletionSlotProps & { back: ReactNode }) => ReactNode;
  /** More under a saved lesson's end, above its bar. */
  completionDetails?: (props: LessonCompletionSlotProps) => ReactNode;
  /** Before the header's "…", about the screen in sight. Null on one that asks nothing, such as the lesson's map. */
  headerAction?: (screen: { stepId: string | null }) => ReactNode;
  /**
   * The header's last control: after its menu on every screen, and in a company's lesson, which has no menu, while
   * nothing is beside it.
   */
  headerEnd?: ReactNode;
  onProductOpen?: () => void;
  /** Starts the lesson again from its last screen, where the host has nothing after it. */
  onReplay?: () => void;
  /** What a company's lesson is part of, over its name: the way to the whole of it. */
  partOf?: ReactNode;
  productNext?: ReactNode;
  /** Beside the menu, for the step on screen: null between steps. */
  renderHeaderItem?: (step: PlayableLibraryStep | null) => ReactNode;
  /** In the menu, under Sounds. */
  renderSettingItem?: () => ReactNode;
  reportMenuItem?: (target: LessonReportTarget) => ReactNode;
  /** Lesson 1's See plan, the host's own: it counts the plan seen and plays a mission it finished. */
  seePlan?: (reveal: NonNullable<LibraryLessonCompletion["planReveal"]>) => ReactNode;
  /** Why an answer wasn't checked, where the host checks none of its kind instead of too many today. */
  uncheckedReason?: string;
};

export type LessonPlayerRules = {
  /** Every screen is answered: nothing is skipped, and nobody ends it by knowing it already. */
  asksEverything?: boolean;
  /** Right answers in a row, beside a verdict. A host that ranks nobody leaves it out. */
  showsStreak?: boolean;
};

export const LEARNER_RULES: LessonPlayerRules = {};

export type CompanyScreens = {
  /** At a desk, every screen of the lesson beside the open one. */
  Aside: ComponentType;
  Explanation: ComponentType<{ step: StepOf<"explanation"> }>;
  /** What the lesson is called, over its first screen. */
  Opening: ComponentType<{ stepId: string }>;
  /** The play button on a picture. */
  Video: ComponentType<{ corner: PictureCorner; isLarge: boolean; title: string; url: string }>;
};

type LessonPlayerConfig = {
  practiceTakes?: Map<string, Recording & { id: string }>;
  showWritingAlternatives?: boolean;
  canRecordSpokenAnswer?: boolean;
  adapters: LessonPlayerAdapters;
  buddy?: LearnBuddy | null;
  /** On a company's page, for someone who may have no account: only its screens, with no menu, side panel or note on what counts. */
  companyScreens: CompanyScreens | null;
  exampleLines: ExampleLines;
  deferred?: { step: PlayableLibraryStep; stepIndex: number; runId: string; dismiss: () => void };
  lesson: Pick<
    PlayableLibraryLesson,
    "drawing" | "icons" | "id" | "language" | "summary" | "targetLanguage" | "title"
  > &
    ReaderScriptView;
  linkComponent: PlayerLinkComponent;
  outline: boolean;
  saved?: boolean;
  routes: LessonPlayerRoutes;
  savingSounds?: boolean;
  setSoundsEnabled: (enabled: boolean) => void;
  rules?: LessonPlayerRules;
  slots: LessonPlayerSlots;
  soundsEnabled: boolean;
  track: TrackEvent;
};

type LessonPlayerRuntime = {
  actions: LessonPlayerActions;
  /** Every attempt in the lesson, which says the screens it can still show (`state` shows the one in view). */
  played: LessonPlayerState;
  screen: LessonScreen;
  state: LessonPlayerState;
};

export const LessonPlayerConfigContext = createContext<LessonPlayerConfig | null>(null);
export const LessonPlayerRuntimeContext = createContext<LessonPlayerRuntime | null>(null);

export function useLessonPlayerConfig(): LessonPlayerConfig {
  const config = use(LessonPlayerConfigContext);

  if (!config) {
    throw new Error("Lesson player parts must be used within a LessonPlayerProvider");
  }

  return config;
}

export function useShowsWritingAlternatives(): boolean {
  const { rules, showWritingAlternatives = true } = useLessonPlayerConfig();
  return showWritingAlternatives && !rules?.asksEverything;
}

export function useLessonPlayer(): LessonPlayerRuntime {
  const runtime = use(LessonPlayerRuntimeContext);

  if (!runtime) {
    throw new Error("Lesson player parts must be used within a LessonPlayerProvider");
  }

  return runtime;
}
