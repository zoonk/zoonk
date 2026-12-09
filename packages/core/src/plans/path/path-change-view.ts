import "server-only";
import { prisma } from "@zoonk/db";
import { parsePlanChangePayload } from "../_utils/plan-change-payload";
import { canUndoChange, toPlanChangeView } from "../_utils/plan-change-view";
import { type PlanContext } from "../_utils/plan-context";
import { hashKeyed } from "../_utils/plan-inputs-key";
import { type PlanChangeRow } from "../_utils/read-plan-changes";
import { type PathChangeView } from "../plan-path-view-contract";
import { type PathEffect } from "./path-effect-contract";
import { isPathOperation, isPathProposal } from "./path-operations";

export function getPathQuote(effect: PathEffect | undefined): string | null {
  return effect ? hashKeyed(effect) : null;
}

const VISIBLE_CHANGES = 10;

export function toPathChangeView({
  change,
  context,
  hasSnapshot,
}: {
  change: PlanChangeRow;
  context: PlanContext;
  hasSnapshot: boolean;
}): PathChangeView {
  const goal = context.goal;
  const planVersion = context.plan.version;
  const payload = parsePlanChangePayload(change.payload);

  const operations = payload.operations.filter((operation) =>
    isPathOperation(operation, goal.kind),
  );

  const legacyEffect = payload.effect;

  return {
    canApply:
      change.status === "proposed" &&
      isPathProposal({ goalKind: goal.kind, kind: change.kind, operations: payload.operations }),
    canUndo:
      hasSnapshot &&
      canUndoChange({ change, planVersion }) &&
      (operations.length > 0 ||
        (payload.operations.length === 0 &&
          (change.kind === "testedOut" || change.kind === "relearn"))),
    createdAt: change.createdAt.toISOString(),
    effect:
      payload.pathEffect ??
      (legacyEffect
        ? {
            lessonsAdded: legacyEffect.lessonsAdded,
            lessonsRemoved: legacyEffect.lessonsRemoved,
            topics: [
              ...new Set([
                ...(legacyEffect.topicsAdded ?? []).flatMap(({ topics }) => topics),
                ...(legacyEffect.topicsLeftOut ?? []).flatMap(({ topics }) => topics),
              ]),
            ],
          }
        : null),
    id: change.id,
    kind: change.kind,
    lessonsKnown: payload.lessonsSkipped ?? 0,
    officialDate: goal.kind === "exam" ? payload.officialDate : null,
    operations,
    quote: getPathQuote(payload.pathEffect),
    reason: toPlanChangeView({ change, goal, planVersion }).reason,
    source: payload.source,
    status: change.status,
  };
}

export function isVisiblePathChange(change: PlanChangeRow, context: PlanContext) {
  const { operations } = parsePlanChangePayload(change.payload);
  const goalKind = context.goal.kind;

  if (change.status === "proposed") {
    return isPathProposal({ goalKind, kind: change.kind, operations });
  }

  return operations.length > 0
    ? operations.some((operation) => isPathOperation(operation, goalKind))
    : ["testedOut", "relearn", "coverageChanged", "noticeChanged"].includes(change.kind);
}

export async function readPathChangeViews(context: PlanContext): Promise<PathChangeView[]> {
  const rows = await prisma.planChange.findMany({
    include: { snapshot: { select: { changeId: true } } },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    where: { planId: context.plan.id, status: { in: ["applied", "proposed"] } },
  });

  return rows
    .filter((change) => isVisiblePathChange(change, context))
    .map((change) => toPathChangeView({ change, context, hasSnapshot: change.snapshot !== null }))
    .toSorted((a, b) => Number(b.status === "proposed") - Number(a.status === "proposed"))
    .slice(0, VISIBLE_CHANGES);
}
