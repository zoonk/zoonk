import { type TestProgress } from "./focus-test-progress";
import {
  START_PACE_MS,
  type SittingKind,
  getSittingMinutes,
  getSittingQuestions,
} from "./focus-test-rules";

/** What the sitting can still do, from what the engine found to ask next. */
export type AskingNow = {
  /** The subject of the question to ask; null when there is none. */
  nextSubject: string | null;
  /** Nothing useful is left to ask in the subjects quick questions can check. */
  settled: boolean;
  /** The question to ask next is still being written. */
  waiting: boolean;
};

/**
 * The open sitting asks nothing more: its promised count was reached, every starting point is
 * set, or no question is ready for what's left, which the next sessions ask.
 */
export function isSittingOver({
  asking,
  progress,
}: {
  asking: AskingNow;
  progress: TestProgress;
}): boolean {
  const { sitting } = progress;

  if (!sitting) {
    return false;
  }

  return sitting.left <= 0 || asking.settled || !(asking.nextSubject !== null || asking.waiting);
}

/** A sitting as a start would open it; the API says only its `minutes`. */
export type SittingOffer = { kind: SittingKind; minutes: number; questions: number };

/**
 * The sitting a start opens now. A sitting with no answer yet is still offered as it was promised,
 * so the invitation reads the same after "Start"; null once it has an answer, and when nothing
 * can be asked.
 */
export function getOffer({
  askable,
  openSubjects,
  progress,
}: {
  /** A start has something to ask: a question is ready, being written, or about to be. */
  askable: boolean;
  /** Subjects quick questions can check that still have something to ask. */
  openSubjects: number;
  progress: TestProgress;
}): SittingOffer | null {
  const { paceMs, sitting } = progress;

  if (!askable || (sitting && sitting.answered > 0)) {
    return null;
  }

  const kind = sitting?.kind ?? (progress.answers > 0 ? "continuation" : "first");

  const questions =
    sitting?.questions ?? getSittingQuestions({ kind, paceMs, quickSubjects: openSubjects });

  if (questions === 0) {
    return null;
  }

  return {
    kind,
    minutes: getSittingMinutes({ paceMs: kind === "first" ? START_PACE_MS : paceMs, questions }),
    questions,
  };
}
