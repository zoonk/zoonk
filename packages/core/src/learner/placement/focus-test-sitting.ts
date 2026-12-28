import { type TestProgress } from "./focus-test-progress";
import { type SittingKind, getQuickTestQuestions, isFullTestChoice } from "./focus-test-rules";
import { getTestMinutes } from "./test-minutes";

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
 * set, or no question is ready for what's left.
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

/** A sitting as a start would open it. */
export type SittingOffer = { kind: SittingKind; minutes: number; questions: number };

function toOffers(kind: SittingKind, questions: number): SittingOffer[] {
  return questions > 0 ? [{ kind, minutes: getTestMinutes(questions), questions }] : [];
}

/**
 * The sittings a start can open now, the one it opens unasked first: the quick test until the
 * learner has an answer, with the full one beside it when it's really longer, and the full one from
 * then on. A sitting with no answer yet is still offered as it was promised, so the invitation reads
 * the same after "Start"; none once it has an answer.
 */
export function listOffers({
  canAsk,
  fullQuestions,
  openSubjects,
  progress,
}: {
  /** A quick question is ready, being written, or about to be. */
  canAsk: boolean;
  /** 0 when the full test has nothing to ask. */
  fullQuestions: number;
  /** Subjects quick questions can check that still have something to ask. */
  openSubjects: number;
  progress: TestProgress;
}): SittingOffer[] {
  const { answers, sitting } = progress;

  if (sitting) {
    return sitting.answered > 0 ? [] : toOffers(sitting.kind, sitting.questions);
  }

  const full = toOffers("continuation", fullQuestions);

  if (answers > 0) {
    return full;
  }

  const quick = toOffers("first", canAsk ? getQuickTestQuestions(openSubjects) : 0);
  return quick.length === 0 || isFullTestChoice(fullQuestions) ? [...quick, ...full] : quick;
}
