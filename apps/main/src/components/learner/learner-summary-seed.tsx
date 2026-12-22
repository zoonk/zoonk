import { type LearnerSummarySeedValue } from "@zoonk/learner-web/lib/learner/learner-snapshot";
import { LEARNER_SEED_META } from "@zoonk/learner-web/lib/learner/learner-store";
import { readLearnerSummary } from "@zoonk/learner-web/lib/learner/read-learner-summary";
import { logWarning } from "@zoonk/utils/logger";
import { navigation } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { Suspense } from "react";
import { ProvideLearnerSeed } from "./learner-seed-provider";

/** A summary that can't be read leaves the frame's neutral look, not the page. */
async function readSeed(): Promise<LearnerSummarySeedValue> {
  try {
    const summary = await readLearnerSummary();
    return summary ? { status: "ready", summary } : { status: "visitor" };
  } catch (error) {
    // Next's own signals (dynamic rendering, redirects) must keep propagating.
    unstable_rethrow(error);
    logWarning("Learner summary failed to load; the frame keeps its neutral look", error);
    return { status: "failed" };
  }
}

/** Never for a prefetch or the static shell. */
async function readSeedOnNavigation(): Promise<LearnerSummarySeedValue> {
  await navigation();
  return readSeed();
}

/** The meta keeps the browser from fetching the same summary again while it streams. */
export function LearnerSummarySeed() {
  const seed = readSeedOnNavigation();

  return (
    <>
      <meta content="" name={LEARNER_SEED_META} />
      <Suspense fallback={null}>
        <ProvideLearnerSeed seed={seed} />
      </Suspense>
    </>
  );
}

const VISITOR_SEED: Promise<LearnerSummarySeedValue> = Promise.resolve({ status: "visitor" });

/** Only for the home page: `proxy.ts` sends anyone holding a session cookie to Today before it renders. */
export function VisitorSummarySeed() {
  return (
    <>
      <meta content="" name={LEARNER_SEED_META} />
      <Suspense fallback={null}>
        <ProvideLearnerSeed seed={VISITOR_SEED} />
      </Suspense>
    </>
  );
}
