import {
  claimQuestionWriting,
  returnQuestionWritingUse,
} from "@zoonk/core/entitlements/question-writing";
import { type ContentAnalytics } from "../_shared/content-analytics";
import { settleHoldStep } from "../brands/steps/hold-steps";

async function claimQuestionWritingStep(input: Parameters<typeof claimQuestionWriting>[0]) {
  "use step";

  return claimQuestionWriting(input);
}

async function returnQuestionWritingUseStep(claim: Parameters<typeof returnQuestionWritingUse>[0]) {
  "use step";

  await returnQuestionWritingUse(claim);
}

/**
 * Claims the questions for the run that writes them, before its first call. `write` says whether
 * the learner got what they asked for; false, without writing, when their plan refuses it.
 */
export async function writeClaimedQuestions({
  analytics,
  write,
  ...writing
}: Parameters<typeof claimQuestionWriting>[0] & {
  analytics?: ContentAnalytics;
  write: (analytics: ContentAnalytics | undefined) => Promise<boolean>;
}): Promise<boolean> {
  const claim = await claimQuestionWritingStep(writing);

  if (!claim) {
    return false;
  }

  const { holdId } = claim;
  const outcome = { delivered: false };

  try {
    outcome.delivered = await write(holdId ? { ...analytics, holdId } : analytics);
    return outcome.delivered;
  } finally {
    await Promise.all([
      outcome.delivered ? null : returnQuestionWritingUseStep(claim),
      holdId ? settleHoldStep(holdId, { isMade: outcome.delivered }) : null,
    ]);
  }
}
