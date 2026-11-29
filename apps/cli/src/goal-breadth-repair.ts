import { usageError } from "./errors.ts";
import { commandUsage } from "./help.ts";

const BREADTHS = new Set(["bounded", "field"]);

export function goalBreadthRepairCommand(
  [goalId]: string[],
  { apply, breadth }: { apply?: boolean; breadth?: string },
) {
  if (!breadth || !BREADTHS.has(breadth)) {
    throw usageError(
      `Give --breadth bounded or --breadth field: ${commandUsage("staff repair-goal-breadth")}`,
    );
  }

  return {
    name: "request",
    request: {
      body: { apply: apply === true, breadth, goalId },
      method: "POST",
      path: "/staff/goal-breadth-repair",
    },
  } as const;
}
