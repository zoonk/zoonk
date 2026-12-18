"use client";

import {
  type MockAnswer,
  type MockAnswerInput,
} from "@zoonk/core/exams/mocks/mock-answer-contract";
import { type MockView } from "@zoonk/core/exams/mocks/mock-contract";
import { type MockDraft } from "@zoonk/core/exams/mocks/mock-view-contract";
import { type OnboardingMissionsView } from "@zoonk/core/onboarding-missions/onboarding-missions-contract";
import { createContext, use } from "react";
import { type LearnBuddy } from "../buddies/use-buddy-name";
import { type ContentWriting } from "../generation/writing-wait";
import { usePreloadBaseMaps } from "../maps/base-map-store";
import { type DraftSaveStatus } from "./draft-save-queue";
import { type MockShownQuestion } from "./mock-pace";
import { type SectionMoves } from "./section-moves";
import { type PendingMockDraft } from "./unsent-drafts";

export type MockPlanOfferOutcome =
  | { lessonsSkipped: number; status: "applied" }
  | { status: "unchanged" };

export type MockEssayGrading = { mock: MockView; status: "graded" };

export type MockPlayOutcome = { played: number; status: "counted" | "usedUp" };

/** Each resolves to null when it didn't go through. */
export type MockActions = {
  /** Skips the lessons the mock showed the learner already knows. */
  adapt: () => Promise<MockPlanOfferOutcome | null>;
  answer: (input: MockAnswerInput) => Promise<boolean | null>;
  endBreak: () => Promise<MockView | null>;
  /** The finished mock as a file for the learner's own tools; null when it couldn't be read. */
  exportFile: () => Promise<{ file: Blob; name: string } | null>;
  finish: () => Promise<MockHandIn | null>;
  gradeEssays: () => Promise<MockEssayGrading | null>;
  onEssayGraded: () => void;
  play: (setId: string) => Promise<MockPlayOutcome | null>;
  readResult: () => Promise<MockView | null>;
  /** A GET, for when the deadline may now be abandoned; never scores the mock. */
  refresh?: () => void;
  /** The run writing the paper when it isn't written yet. */
  startSpeaking: () => Promise<MockView | { generationId: string } | null>;
  submit: (section: number) => Promise<MockHandIn | null>;
};

/** A step that can hand the mock in, with the onboarding missions it may have finished. */
export type MockHandIn = { mock: MockView; onboardingMissions: OnboardingMissionsView | null };

export type MockEssayGradingStatus = "failed" | "grading" | "idle";

export type MockHrefs = {
  again: string;
  answers?: (itemId: string) => string | null;
  continue: string;
  exit: string;
  /** Practice on one finished mock's mistakes. */
  mistakes: (mockId: string) => string;
  speakingTask: (conversationId: string) => string;
};

export type MockStep = "endBreak" | "finish" | "startSpeaking" | "submit";

export type MockRunner = {
  answer: (answer: MockAnswer | { dontKnow: true } | null) => void;
  busy: MockStep | null;
  drafts: Record<string, PendingMockDraft>;
  error: boolean;
  essayGrading: MockEssayGradingStatus;
  failedDrafts: Partial<Record<string, MockDraft>>;
  finish: () => Promise<void>;
  gradeEssays: () => Promise<void>;
  lastQuestion: boolean;
  endBreak: () => Promise<void>;
  go: (position: number) => void;
  moves: SectionMoves;
  /** What this device's hand-in finished, for the result's story; null on a result read back. */
  onboardingMissions: MockHandIn["onboardingMissions"];
  pending: boolean;
  /**
   * Resolves false when the mock had no play left, which stops the recording; one the server
   * couldn't count keeps going.
   */
  play: (setId: string) => Promise<boolean>;
  position: number;
  retrySaves: () => void;
  saveStatus: DraftSaveStatus;
  savedDrafts: Record<string, MockDraft>;
  savesInFlight: () => Promise<unknown> | null;
  shown: MockShownQuestion | null;
  slow: boolean;
  speakingWriting: ContentWriting | null;
  startSpeaking: () => Promise<void>;
  submitSection: () => Promise<void>;
  timeOutQuestion: () => void;
  timeUp: boolean;
  toggleUnsure: () => void;
  view: MockView;
  write: (answer: MockAnswer | null) => void;
};

type MockScreenValue = {
  actions: MockActions;
  ask?: React.ReactNode;
  buddy?: LearnBuddy | null;
  hrefs: MockHrefs;
  runner: MockRunner;
};

const MockContext = createContext<MockScreenValue | null>(null);

export function MockProvider({
  children,
  value,
}: {
  children: React.ReactNode;
  value: MockScreenValue;
}) {
  usePreloadBaseMaps(value.runner.view);
  return <MockContext value={value}>{children}</MockContext>;
}

export function useMockScreen(): MockScreenValue {
  const value = use(MockContext);

  if (!value) {
    throw new Error("Mock parts must be used within a MockScreen");
  }

  return value;
}
