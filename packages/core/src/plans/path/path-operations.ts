import { type GoalKind } from "@zoonk/db";
import { type z } from "zod";
import { type pathOperationSchema } from "../path-plan-contract";
import { type PlanOperation } from "../plan-contract";

type RetiredOperation =
  | "addLightWeek"
  | "fitLessons"
  | "fitPhaseDates"
  | "moveWeeklyEvent"
  | "setDailyMinutes"
  | "setWeekdayMinutes";

export type PathOperation = z.infer<typeof pathOperationSchema>;

const RETIRED_OPERATIONS: ReadonlySet<string> = new Set<RetiredOperation>([
  "addLightWeek",
  "fitLessons",
  "fitPhaseDates",
  "moveWeeklyEvent",
  "setDailyMinutes",
  "setWeekdayMinutes",
]);

const RETIRED_CHANGES: ReadonlySet<string> = new Set(["missedDays", "estimateUpdated", "resumed"]);

export function isPathOperation(
  operation: PlanOperation,
  goalKind: GoalKind,
): operation is PathOperation {
  return (
    !RETIRED_OPERATIONS.has(operation.kind) &&
    (operation.kind !== "setTargetDate" || (goalKind === "exam" && operation.targetDate !== null))
  );
}

export function isPathProposal({
  goalKind,
  kind,
  operations,
}: {
  goalKind: GoalKind;
  kind: string;
  operations: readonly PlanOperation[];
}) {
  return (
    !RETIRED_CHANGES.has(kind) &&
    operations.length > 0 &&
    operations.every((operation) => isPathOperation(operation, goalKind))
  );
}
