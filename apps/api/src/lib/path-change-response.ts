import { pathOperationSchema } from "@zoonk/core/plans/path-plan-contract";
import { type z } from "zod";
import { type planChangeSchema } from "@zoonk/core/plans/plan-change-contract";

export function serializePathChange(change: z.infer<typeof planChangeSchema>) {
  const { effect } = change;

  return {
    canApply: change.canApply,
    canUndo: change.canUndo,
    createdAt: change.createdAt,
    effect: effect
      ? {
          lessonsAdded: effect.lessonsAdded,
          lessonsRemoved: effect.lessonsRemoved,
          topics: [
            ...new Set([
              ...(effect.topicsAdded ?? []).flatMap(({ topics }) => topics),
              ...(effect.topicsLeftOut ?? []).flatMap(({ topics }) => topics),
            ]),
          ],
        }
      : null,
    id: change.id,
    kind: change.kind,
    lessonsKnown: change.lessonsSkipped,
    officialDate: change.officialDate,
    operations: change.operations.flatMap((operation) => {
      const parsed = pathOperationSchema.safeParse(operation);
      return parsed.success ? [parsed.data] : [];
    }),
    quote: null,
    reason: change.reason,
    source: change.source,
    status: change.status,
  };
}
