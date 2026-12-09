import { type MockSectionPace } from "@zoonk/core/exams/mocks/mock-view-contract";
import { MS_PER_SECOND } from "@zoonk/utils/date";

export type MockPaceVerdict = "onPace" | "speedUp";

/** `mark` is where an even pace would have the answered bar by now, from 0 to 1. */
export type MockPaceReading = { mark: number; verdict: MockPaceVerdict };

/** Two questions' time behind says "speed up"; it holds until the learner is within one. */
const SPEED_UP_BEHIND = 2;
const BACK_ON_PACE_BEHIND = 1;

type Counts = { essays: number; questions: number };

/** Null until two questions' time has passed, and once every question is answered. */
export function readMockPace({
  answered,
  now,
  pace,
  previous,
  total,
}: {
  answered: Counts;
  now: number;
  pace: MockSectionPace;
  previous: MockPaceVerdict | null;
  total: Counts;
}): MockPaceReading | null {
  const elapsed = (now - new Date(pace.startedAt).getTime()) / MS_PER_SECOND;
  const done = answered.questions * pace.questionSeconds + answered.essays * pace.essaySeconds;
  const answeredCount = answered.questions + answered.essays;
  const totalCount = total.questions + total.essays;

  if (answeredCount >= totalCount || elapsed < SPEED_UP_BEHIND * pace.questionSeconds) {
    return null;
  }

  const behind = (elapsed - done) / pace.questionSeconds;

  const speedUp =
    behind >= SPEED_UP_BEHIND || (previous === "speedUp" && behind > BACK_ON_PACE_BEHIND);

  return {
    mark: Math.min(1, Math.max(0, (answeredCount + behind) / totalCount)),
    verdict: speedUp ? "speedUp" : "onPace",
  };
}
