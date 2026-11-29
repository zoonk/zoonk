import { type LearnerSummary } from "@zoonk/core/learner/summary/learner-summary-contract";
import {
  type LearnerId,
  type LearnerSummarySeedValue,
  type LearnerSummaryState,
  getUntilChange,
  isSeedExpected,
  isTapLearner,
} from "./learner-snapshot";
import {
  NOT_LOADED,
  accept,
  fail,
  getHeldIdentity,
  install,
  readLearnerSummary,
  readOrGuess,
  store,
} from "./learner-summary-core";
import { getSessionHint, hasSessionHint } from "./session-hint";

export const LEARNER_SEED_META = "zoonk-learner-seed";

const SEED_WAIT_MS = 10_000;

/**
 * The page's own render streams the summary in; the browser reads it only if that never comes. That
 * read is sent after the page's request, so a seed arriving late can't settle who it is.
 */
function waitForSeed() {
  if (store.seedTimer !== undefined) {
    return;
  }

  store.seedTimer = setTimeout(() => {
    if (store.state.status === "not-loaded") {
      readOrGuess({ verify: true });
    }
  }, SEED_WAIT_MS);
}

export function ensureLearnerSummary(): void {
  if (typeof document === "undefined") {
    return;
  }

  install();

  const { state } = store;

  if (state.status === "not-loaded") {
    if (isSeedExpected(LEARNER_SEED_META)) {
      waitForSeed();
      return;
    }

    readOrGuess();
    return;
  }

  if (state.status === "ready" && getUntilChange(state.summary, store) === 0) {
    void readLearnerSummary();
    return;
  }

  if (
    (state.status === "visitor" && hasSessionHint()) ||
    (state.status === "failed" && getSessionHint() !== "none")
  ) {
    void readLearnerSummary();
  }
}

export function mergeLearnerSummarySeed(seed: LearnerSummarySeedValue): void {
  install();

  // Who holds the session is being checked: only a read settles it (asked again if it failed).
  if (store.verifying !== null) {
    if (store.inFlight === null) {
      void readLearnerSummary({ verify: true });
    }

    return;
  }

  if (seed.status === "failed") {
    fail();
    return;
  }

  if (seed.status === "visitor") {
    accept({ readAt: 0, source: "server", summary: null }, { fresh: false });
    return;
  }

  accept(
    { readAt: seed.summary.readAt, source: "server", summary: seed.summary },
    { fresh: false },
  );
}

export function getLearnerGeneration(): number {
  return store.generation;
}

/** While a check of who holds the session is out, still the learner held before it. */
export function getLearnerId(): LearnerId {
  const held = getHeldIdentity();
  return held ? held.userId : held;
}

/** Until a check of who holds the session answers, even one that failed, the browser doesn't know. */
async function getSettledLearnerId(): Promise<LearnerId> {
  const read = store.inFlight;
  const unsettled = store.verifying !== null || getHeldIdentity() === undefined;

  if (read && unsettled) {
    await read.promise;
    return getSettledLearnerId();
  }

  return store.verifying === null ? getLearnerId() : undefined;
}

/** A sign-in in this tab changed who holds the session, so the learner held before it is checked again. */
export function noteSignIn(): void {
  install();
  void readLearnerSummary({ verify: true });
}

/**
 * Call it with the tap. The check it returns says, once the tap's answer is in, whether the learner
 * who made it (`rendered`: the one its page was drawn for, when it knows) still holds the session.
 */
export function learnerStaying(rendered?: string): () => Promise<boolean> {
  const tapped = rendered ?? getLearnerId();
  return async () => isTapLearner({ held: await getSettledLearnerId(), tapped });
}

/**
 * Takes it only for the identity held when the action was sent (`generation`), so an old session's
 * cookies never restore it.
 */
export function mergeLearnerSummary({
  generation,
  summary,
}: {
  generation: number;
  summary: LearnerSummary | null;
}): void {
  if (!summary) {
    return;
  }

  if (generation === store.generation) {
    accept({ readAt: summary.readAt, source: "server", summary }, { fresh: false });
  } else {
    void readLearnerSummary({ verify: true });
  }
}

/**
 * A write sent from the browser changed what the frame shows, such as its places: the summary is read
 * again, the page left as it is. A read already out was sent before the write, so another follows it,
 * which later writes join.
 */
export function readLearnerSummaryAgain(): void {
  install();
  void (store.inFlight?.promise ?? Promise.resolve()).then(() => readLearnerSummary());
}

export function getLearnerSummaryState(): LearnerSummaryState {
  return store.state;
}

export function getServerLearnerSummaryState(): LearnerSummaryState {
  return NOT_LOADED;
}

export function subscribeToLearnerSummary(listener: () => void): () => void {
  store.listeners.add(listener);
  return () => store.listeners.delete(listener);
}
