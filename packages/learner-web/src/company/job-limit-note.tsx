"use client";

import { GoalErrorMessage } from "@zoonk/learn/onboarding/entry/goal-error";
import { useGoalLimitWords } from "@zoonk/learn/onboarding/goal-errors";
import { type GoalLimit, needsAccountFor } from "@zoonk/learn/onboarding/onboarding-actions";

/** The limit that stopped someone's plan for a job. */
export default function JobLimitNote({ limit }: { limit: GoalLimit }) {
  const words = useGoalLimitWords();

  return (
    <GoalErrorMessage
      error={{ limit, message: words(limit), needsAccount: needsAccountFor(limit.reason) }}
    />
  );
}
