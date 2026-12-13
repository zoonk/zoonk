import { type GoalKind } from "@zoonk/db";
import { type PathOperation } from "../path-plan-contract";
import { type PlanOperation } from "../plan-contract";

export { type PathOperation } from "../path-plan-contract";

export function isPathOperation(
  operation: PlanOperation,
  goalKind: GoalKind,
): operation is PathOperation {
  return (
    operation.kind !== "setTargetDate" || (goalKind === "exam" && operation.targetDate !== null)
  );
}

export function isPathProposal({
  goalKind,
  operations,
}: {
  goalKind: GoalKind;
  operations: readonly PlanOperation[];
}) {
  return (
    operations.length > 0 && operations.every((operation) => isPathOperation(operation, goalKind))
  );
}
