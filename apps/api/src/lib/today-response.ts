import { type GoalTodayView } from "@zoonk/core/view-models/today/get-today";
import { type z } from "zod";
import { todayResponseSchema } from "./openapi/schemas/today";

type TodayResponse = z.input<typeof todayResponseSchema>;

function serializeAllowance({
  allowance,
  coveredBy,
}: {
  allowance: GoalTodayView["allowance"];
  coveredBy: string | null;
}): TodayResponse["allowance"] {
  return allowance
    ? {
        ...allowance,
        coveredBy,
        items: allowance.items.map((item) => ({
          ...item,
          availableAt: item.availableAt?.toISOString() ?? null,
        })),
        resets: { day: allowance.resets.day.toISOString() },
      }
    : null;
}

export function serializePathToday({
  coveredBy,
  today,
}: {
  /** The company that pays for what this person learns alone. */
  coveredBy: string | null;
  today: GoalTodayView;
}) {
  return todayResponseSchema.parse({
    ...today,
    allowance: serializeAllowance({ allowance: today.allowance, coveredBy }),
    insight: null,
  } satisfies TodayResponse);
}
