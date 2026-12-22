import { type Comparison } from "./schemas";

type Check = Comparison["checks"][number];
export function hasCheckFailure(check: Check) {
  return check.passed < check.total || check.problems.length > 0 || hasBlockingCheck(check);
}

export function hasBlockingCheck(check: Check) {
  return (check.blockingProblems?.length ?? 0) > 0;
}

export function applyCheckPolicy({ check, taskId }: { check: Check; taskId: string }): Check {
  if (
    taskId !== "lesson-writer" ||
    check.name !== "code checks" ||
    !check.blockingProblems?.length
  ) {
    return check;
  }

  // The writer comparison samples first drafts, which production sends to a fixer on gate failure.
  return {
    ...check,
    blockingProblems: undefined,
    problems: [...new Set([...check.problems, ...check.blockingProblems])],
  };
}
