import { type GoalTodayView } from "@zoonk/core/view-models/today/get-today";
import { todayResponseSchema } from "./openapi/schemas/today";

function serializeAllowance(allowance: GoalTodayView["allowance"]) {
  return allowance
    ? {
        ...allowance,
        items: allowance.items.map((item) => ({
          ...item,
          availableAt: item.availableAt?.toISOString() ?? null,
        })),
        resets: { day: allowance.resets.day.toISOString() },
      }
    : null;
}

export function serializePathToday(today: GoalTodayView) {
  return todayResponseSchema.parse({
    ...today,
    allowance: serializeAllowance(today.allowance),
    insight: today.insight
      ? { ...today.insight, createdAt: today.insight.createdAt.toISOString() }
      : null,
  });
}
