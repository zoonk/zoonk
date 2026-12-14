"use client";

import { useLearnerSummary } from "@/lib/learner/use-learner-summary";
import { getActiveGoalLimit } from "@zoonk/core/entitlements/limits";
import { useActiveGoalLimitWords } from "@zoonk/learn/onboarding/active-goal-limit-words";
import { useExtracted } from "next-intl";

export function useCourseGoals() {
  const learner = useLearnerSummary();
  const summary = learner.status === "ready" ? learner.summary : null;

  const goals =
    summary?.goals.filter((goal) => goal.status === "active" && goal.kind !== "explain") ?? [];

  const limit = summary && getActiveGoalLimit(summary.tier);
  const full = limit !== null && goals.length >= limit;

  return { full, goals, guest: summary?.tier === "guest" };
}

export function CourseStartNote({
  full = false,
  guest = false,
}: {
  full?: boolean;
  guest?: boolean;
}) {
  const t = useExtracted();
  const limitWords = useActiveGoalLimitWords();
  const limit = full ? limitWords(guest ? "guest" : "activeGoals") : null;

  return (
    <span className="text-muted-foreground text-left text-sm tracking-normal">
      {limit ? (
        <>
          {limit.title && <span className="block font-medium">{limit.title}</span>}
          {limit.line}
        </>
      ) : (
        t({
          description:
            "Today is the name of a tab, not a date. The new course will be selected on that tab. Selecting the new course name opens the menu to go back to the PREVIOUS goal, whose progress is kept.",
          message:
            "Today will show this course. Select its name to switch back without losing progress.",
        })
      )}
    </span>
  );
}
