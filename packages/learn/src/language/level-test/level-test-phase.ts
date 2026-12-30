import {
  type LanguageLevelTestView,
  type LevelTestAnswerInput,
  type LevelTestResult,
} from "@zoonk/core/language/level-test/level-test-contract";
import { LEVEL_TEST_BLOCK_SIZE } from "@zoonk/core/language/level-test/level-test-size";
import { MS_PER_SECOND } from "@zoonk/utils/date";
import { LEFT, untilNavigation } from "@zoonk/utils/page-visit";

export type ReadyLevelTest = Extract<LanguageLevelTestView, { status: "ready" }>;

export function toLevelTestGroups(total: number): number[] {
  const reading = Math.min(LEVEL_TEST_BLOCK_SIZE, total);
  const listening = Math.min(LEVEL_TEST_BLOCK_SIZE, total - reading);
  const check = total - reading - listening;

  return [reading, listening, check].filter((size) => size > 0);
}

/** Slower than normal, so a level test isn't a test of catching fast speech. */
export const LISTENING_RATE = 0.9;

/**
 * A message's length as the learner hears it. A length rounds to the nearest second, so it reads
 * the same before, during and after a play.
 */
export function toHeardLengthMs(clipMs: number): number {
  return Math.round(clipMs / LISTENING_RATE / MS_PER_SECOND) * MS_PER_SECOND;
}

export type ListeningOut = "cantListen" | "notUnderstood" | "skip";

/** Only a learner with a playable recording can choose to end listening for the whole test. */
export function toListeningOut({
  hasRecording,
  heard,
  playFailed,
}: {
  hasRecording: boolean;
  heard: boolean;
  playFailed: boolean;
}): ListeningOut {
  if (heard) {
    return "notUnderstood";
  }

  return !hasRecording || playFailed ? "skip" : "cantListen";
}

/** What the test asks before it starts, from the server. */
export type LevelTestOffer = { estimatedMinutes: number; total: number };

export type LevelTestPhase =
  | { kind: "loadFailed" | "loading" }
  | { kind: "offer"; offer: LevelTestOffer }
  | { attemptId: string; kind: "waiting" }
  /** The test asks nothing more and isn't closed yet: closing it is the next save. */
  | { attemptId: string; kind: "finish" }
  /** `failures`: saves from this question (answers and Stop) that failed in a row. */
  | { attemptId: string; failures: number; kind: "test"; test: ReadyLevelTest }
  | {
      kind: "result";
      offer?: LevelTestOffer;
      nextTestOutLevel: string | null;
      result: LevelTestResult | null;
    };

/**
 * Where a read of the test leaves the learner: an open test goes on at its next question. A
 * finished one shows its result. A visit from All stages keeps the offer for an explicit retake.
 */
export function toOpenedLevelTestPhase({
  surface,
  view,
}: {
  surface: "onboarding" | "plan";
  view: LanguageLevelTestView | null;
}): LevelTestPhase {
  if (!view) {
    return { kind: "loadFailed" };
  }

  const ownResult =
    view.attemptId && view.result?.attemptId === view.attemptId ? view.result : null;

  const offer = { estimatedMinutes: view.estimatedMinutes, total: view.total };

  if (ownResult) {
    return {
      kind: "result",
      nextTestOutLevel: null,
      result: ownResult,
      ...(surface === "plan" && { offer }),
    };
  }

  if (!view.attemptId) {
    return { kind: "offer", offer };
  }

  if (view.status === "preparing") {
    return { attemptId: view.attemptId, kind: "waiting" };
  }

  if (view.next.kind !== "question" && view.next.kind !== "confirmation") {
    return { attemptId: view.attemptId, kind: "finish" };
  }

  return { attemptId: view.attemptId, failures: 0, kind: "test", test: view };
}

/** After a lost reply, send again only if the same attempt still asks this question. */
export async function sendLevelAnswer({
  actions,
  input,
  retry,
}: {
  actions: {
    answer: (input: LevelTestAnswerInput) => Promise<LanguageLevelTestView | null>;
    get: () => Promise<LanguageLevelTestView | null>;
  };
  input: LevelTestAnswerInput;
  retry: boolean;
}) {
  if (retry) {
    const current = await untilNavigation(actions.get());

    if (
      current === LEFT ||
      current?.status !== "ready" ||
      current.attemptId !== input.attemptId ||
      current.result?.attemptId === input.attemptId ||
      current.next.kind === "done" ||
      current.next.question.id !== input.questionId
    ) {
      return current;
    }
  }

  return untilNavigation(actions.answer(input));
}
