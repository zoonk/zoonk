"use client";

import { type LearnerSummaryState } from "@/lib/learner/learner-snapshot";
import { useLearnerSummary } from "@/lib/learner/use-learner-summary";
import { setReportedUser } from "@zoonk/core/analytics/sentry-browser";
import { useEffect } from "react";

/** Undefined while the summary is unknown, so reports keep the account they last named. */
function getUserId(learner: LearnerSummaryState): string | null | undefined {
  if (learner.status === "visitor") {
    return null;
  }

  return learner.status === "ready" ? learner.summary.identity.userId : undefined;
}

/** Apart from analytics: reports name the account by its id alone, whatever it chose about usage data. */
export function ErrorReportingUser() {
  const userId = getUserId(useLearnerSummary());

  useEffect(() => {
    if (userId !== undefined) {
      setReportedUser(userId);
    }
  }, [userId]);

  return null;
}
