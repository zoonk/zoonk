import "server-only";
import { isDeepStrictEqual } from "node:util";
import { type PlanChange } from "@zoonk/db";
import { unchanged, writeLearnerChange } from "../../learner/_utils/write-learner-change";
import {
  type PlanChangePayload,
  parsePlanChangePayload,
  toPlanChangePayload,
} from "./plan-change-payload";
import { type PlanContext } from "./plan-context";
import { getPlanPreviewBasis, isCurrentPlanPreview } from "./plan-preview-basis";
import { revalidatePlanTags } from "./replan";

/** Nothing was applied: the proposal now holds today's numbers, for the learner to answer again. */
export const REPRICED = { status: "repriced" } as const;

/**
 * A proposal's numbers were worked out for one study day and one version of the plan. Accepted
 * later, it applies only when today's numbers are the ones the learner saw.
 */
export async function repriceProposal({
  change,
  context,
  deepen,
  effect,
  operations,
}: { change: PlanChange; context: PlanContext } & Pick<
  PlanChangePayload,
  "deepen" | "effect" | "operations"
>) {
  const payload = parsePlanChangePayload(change.payload);

  const { deepen: _previousCard, ...rest } = payload;

  const priced = parsePlanChangePayload(
    toPlanChangePayload({
      ...rest,
      ...(deepen && { deepen }),
      effect,
      operations,
      previewBasis: getPlanPreviewBasis(context),
    }),
  );

  const hasDeepening = operations.some((operation) => operation.kind === "deepenTopic");
  const sameEffect = isDeepStrictEqual(priced.effect, payload.effect);

  if (
    hasDeepening
      ? sameEffect &&
        isDeepStrictEqual(priced.deepen, payload.deepen) &&
        isDeepStrictEqual(priced.operations, payload.operations)
      : isCurrentPlanPreview({ basis: payload.previewBasis, context }) || sameEffect
  ) {
    return null;
  }

  const refusal = await writeLearnerChange({ userId: context.goal.userId }, async (tx) => {
    const { count } = await tx.planChange.updateMany({
      data: { payload: toPlanChangePayload(priced) },
      where: { id: change.id, planId: context.plan.id, status: "proposed" },
    });

    return count === 0 ? unchanged({ status: "conflict" as const }) : null;
  });

  if (refusal) {
    return refusal;
  }

  revalidatePlanTags(context.goal.userId);

  return REPRICED;
}
