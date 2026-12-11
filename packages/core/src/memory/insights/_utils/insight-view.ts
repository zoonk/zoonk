import { type MemoryInsight } from "@zoonk/db";
import { type MemoryInsightView } from "../../memory-contract";

export function toMemoryInsightView(insight: MemoryInsight): MemoryInsightView | null {
  if (insight.kind !== "tip" || !insight.message) {
    return null;
  }

  return {
    createdAt: insight.createdAt,
    goalId: insight.goalId,
    id: insight.id,
    kind: insight.kind,
    message: insight.message,
    status: insight.status,
  };
}
