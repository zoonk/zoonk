import { type GoalTodayView } from "@zoonk/core/view-models/today/get-today";
import { type z } from "zod";
import { serializeAllowance } from "./allowance-response";
import { todayResponseSchema } from "./openapi/schemas/today";

type TodayResponse = z.input<typeof todayResponseSchema>;

export function serializePathToday({
  coveredBy,
  today,
}: {
  coveredBy: string | null;
  today: GoalTodayView;
}) {
  return todayResponseSchema.parse({
    ...today,
    allowance: serializeAllowance({ allowance: today.allowance, coveredBy }),
    insight: null,
  } satisfies TodayResponse);
}
