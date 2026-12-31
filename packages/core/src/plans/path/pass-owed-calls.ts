import { type ContextPlanItem } from "../_utils/plan-context";
import { type PlanOperation } from "../plan-contract";
import { readPathItem } from "./build-path";
import { listAskedMoves } from "./chapter-moves";
import { listOwedCalls } from "./unit-calls";

/** A learner who asks for a chapter next passes over the call they owe, still free to start. */
export function passOwedCalls({
  items,
  operations,
}: {
  items: readonly ContextPlanItem[];
  operations: readonly PlanOperation[];
}): ContextPlanItem[] {
  const asksNext = listAskedMoves(operations).some((move) => move.to === "next");

  const owed = asksNext ? listOwedCalls(items.flatMap((item) => readPathItem(item) ?? [])) : [];
  const passed = new Set(owed.map((call) => call.id));

  return items.map((item) =>
    passed.has(item.id) ? { ...item, status: "skipped" as const } : item,
  );
}
