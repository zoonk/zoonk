import { type MockSectionPace } from "@zoonk/core/exams/mocks/mock-view-contract";
import { MS_PER_SECOND } from "@zoonk/utils/date";

export type MockPaceVerdict = "onPace" | "speedUp";

/** The question on screen and when it appeared, whose time isn't in its draft until the learner leaves it. */
export type MockShownQuestion = { at: number; itemId: string };

/** `mark` is where an even pace would have the answered bar by now, from 0 to 1. */
export type MockPaceReading = { mark: number; verdict: MockPaceVerdict };

/**
 * "Speed up" comes two questions' time behind and holds until the learner is within one, but never
 * lets them fall behind by more than a share of the time left, so the last minutes still warn.
 */
const SPEED_UP = { questions: 2, shareOfLeft: 0.1 };
const BACK_ON_PACE = { questions: 1, shareOfLeft: 0.05 };

/**
 * Null until two questions' time has passed, and once every question is answered. `answered` and
 * `total` count as the answered bar does; an essay is credited by the time spent on it, up to its
 * share of the clock.
 */
export function readMockPace({
  answered,
  answeredQuestions,
  elapsedMs,
  essayMs,
  leftMs,
  pace,
  previous,
  total,
}: {
  answered: number;
  answeredQuestions: number;
  elapsedMs: number;
  essayMs: readonly number[];
  leftMs: number;
  pace: Pick<MockSectionPace, "essaySeconds" | "questionSeconds">;
  previous: MockPaceVerdict | null;
  total: number;
}): MockPaceReading | null {
  const elapsed = elapsedMs / MS_PER_SECOND;
  const left = leftMs / MS_PER_SECOND;

  if (answered >= total || elapsed < SPEED_UP.questions * pace.questionSeconds) {
    return null;
  }

  const essays = essayMs.reduce(
    (sum, ms) => sum + Math.min(ms / MS_PER_SECOND, pace.essaySeconds),
    0,
  );

  const behind = elapsed - answeredQuestions * pace.questionSeconds - essays;

  const allowance = (rule: typeof SPEED_UP) =>
    Math.min(rule.questions * pace.questionSeconds, rule.shareOfLeft * left);

  const speedUp =
    behind >= allowance(SPEED_UP) || (previous === "speedUp" && behind > allowance(BACK_ON_PACE));

  return {
    mark: Math.min(1, Math.max(0, (answered + behind / pace.questionSeconds) / total)),
    verdict: speedUp ? "speedUp" : "onPace",
  };
}

/** A question's time so far: what its draft saved, and the current visit while it's on screen. */
export function timeOnQuestionMs({
  durationMs,
  itemId,
  now,
  shown,
}: {
  durationMs: number;
  itemId: string;
  now: number;
  shown: MockShownQuestion | null;
}): number {
  return shown?.itemId === itemId ? durationMs + Math.max(0, now - shown.at) : durationMs;
}
