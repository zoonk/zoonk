import { type GoalTodayView } from "@zoonk/core/view-models/today/get-today";
import { serializeAllowance } from "./allowance-response";
import { todayResponseSchema } from "./openapi/schemas/today";

export function serializePathToday(today: GoalTodayView) {
  return todayResponseSchema.parse({
    ...today,
    allowance: serializeAllowance(today.allowance),
    insight: null,
  });
}
