import "server-only";
import { type Goal, type TransactionClient } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { loadPartAreas } from "../../exams/choices/load-exam-choices";
import { isLanguageAim, readLanguageAim } from "../../language/aims/language-aims";
import { type PathOperation } from "../path-plan-contract";
import { isAreaOperation } from "../path/area-operations";
import { getSkillArea } from "../path/graph-areas";
import { type PlanOperationError, applyPlanOperations } from "../path/plan-operations";
import { type PlanGraph, type PlanState } from "../path/plan-state";
import { type PlanContext } from "./plan-context";

export function loadGraphPartAreas({
  goal,
  graph,
  tx,
}: {
  goal: Pick<Goal, "examBlueprintId" | "language">;
  graph: PlanGraph;
  tx?: TransactionClient;
}): Promise<Map<string, string>> {
  const areas = [...new Set(graph.skills.map((skill) => getSkillArea(skill)))];

  return loadPartAreas({
    areas,
    examBlueprintId: goal.examBlueprintId,
    language: goal.language,
    tx,
  });
}

function withPartAreas({
  operations,
  partAreas,
}: {
  operations: readonly PathOperation[];
  partAreas: ReadonlyMap<string, string>;
}): PathOperation[] {
  return operations.map((operation) => {
    if (!isAreaOperation(operation)) {
      return operation;
    }

    const narrowed = operation.kind === "focusAreas" ? (operation.parts ?? []) : [];

    const parts = [...partAreas].flatMap(([part, whole]) =>
      operation.areas.includes(whole) &&
      !operation.areas.includes(part) &&
      !narrowed.some(({ area }) => area === whole)
        ? [part]
        : [],
    );

    return parts.length > 0 ? { ...operation, areas: [...operation.areas, ...parts] } : operation;
  });
}

async function loadOperationsWithParts({
  context,
  operations,
}: {
  context: Pick<PlanContext, "goal" | "state">;
  operations: readonly PathOperation[];
}): Promise<PathOperation[]> {
  if (!operations.some((operation) => isAreaOperation(operation))) {
    return [...operations];
  }

  const partAreas = await loadGraphPartAreas({ goal: context.goal, graph: context.state.graph });

  return withPartAreas({ operations, partAreas });
}

export async function applyChangeOperations({
  context,
  operations,
}: {
  context: Pick<PlanContext, "goal" | "state" | "today">;
  operations: readonly PathOperation[];
}): Promise<{ error: PlanOperationError } | { operations: PathOperation[]; state: PlanState }> {
  const withParts = await loadOperationsWithParts({ context, operations });

  const placed = withParts.map((operation) =>
    withPlacedAim({ details: context.goal.details, operation }),
  );

  const result = applyPlanOperations({
    goalKind: context.goal.kind,
    operations: placed,
    state: context.state,
    today: context.today,
  });

  return "error" in result ? result : { operations: placed, state: result.state };
}

/** An aim the learner is already at plans as the plan reads it: the next aim past their start. */
function withPlacedAim({
  details,
  operation,
}: {
  details: unknown;
  operation: PathOperation;
}): PathOperation {
  if (operation.kind !== "setAim" || !isJsonObject(details)) {
    return operation;
  }

  const aim = readLanguageAim({ ...details, targetLevel: null, targetScore: operation.aim });
  return isLanguageAim(aim) ? { ...operation, aim } : operation;
}
