import "server-only";
import { db } from "@zoonk/db";
import { readReachedLevel } from "../../language/levels/reached-level";
import { type PlanContext } from "../_utils/plan-context";
import { type PlanOperation } from "../plan-contract";

function bringsForward(operation: PlanOperation): boolean {
  return operation.kind === "moveChapters" && operation.moves.some(({ to }) => to === "next");
}

/** An easier chapter brought back never takes back the level a language plan already shows. */
export async function keepShownLevel({
  context,
  operations,
}: {
  context: PlanContext;
  operations: readonly PlanOperation[];
}): Promise<PlanContext> {
  if (!operations.some((operation) => bringsForward(operation))) {
    return context;
  }

  const { plan, state } = context;
  const { graph, settings } = state;
  const levelReached = await readReachedLevel(db, { graph, planId: plan.id, settings });

  return levelReached
    ? { ...context, state: { ...state, settings: { ...settings, levelReached } } }
    : context;
}
