"use client";

import { useLearnerSummary } from "@/lib/learner/use-learner-summary";
import { getActiveGoalLimit } from "@zoonk/core/entitlements/limits";
import { type LearnerSummaryGoal } from "@zoonk/core/learner/summary/learner-summary-contract";
import { useGoalLimitWords } from "@zoonk/learn/onboarding/goal-errors";
import { GoalMark, NoGoalMark } from "@zoonk/learn/shell/goal-mark";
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

export function CourseGoals({
  courseTitle,
  goals,
  full = false,
  guest = false,
  showHint = true,
}: {
  courseTitle: string;
  goals: LearnerSummaryGoal[];
  full?: boolean;
  guest?: boolean;
  showHint?: boolean;
}) {
  const t = useExtracted();
  const limitWords = useGoalLimitWords();
  const limit = full ? limitWords({ reason: guest ? "guest" : "activeGoals" }) : null;

  return (
    <span className="flex min-w-0 flex-col gap-2 text-left text-sm tracking-normal wrap-anywhere">
      {goals.map((goal) => (
        <span className="flex items-center gap-2 font-medium" key={goal.id}>
          <GoalMark goal={goal} />
          {goal.displayName}
        </span>
      ))}
      <span className="flex items-center gap-2 font-semibold">
        <NoGoalMark />
        {courseTitle}
      </span>
      {(showHint || limit) && (
        <span className="text-muted-foreground">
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
      )}
    </span>
  );
}
