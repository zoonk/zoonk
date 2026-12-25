import "server-only";
import { proposesNoticeGraph } from "../_utils/notice-graph-proposal";
import { parsePlanChangePayload, readChangeEffect } from "../_utils/plan-change-payload";
import { getPathQuote } from "../_utils/plan-change-quote";
import { canUndoChange, toPlanChangeView } from "../_utils/plan-change-view";
import { type PlanContext } from "../_utils/plan-context";
import { type PlanChangeRow, readChangesWithUndo } from "../_utils/read-plan-changes";
import { type PathChangeView } from "../plan-path-view-contract";
import { isPathOperation, isPathProposal } from "./path-operations";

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

  const skipped = new Set(payload.planItemIds);

  const titles =
    change.kind === "testedOut"
      ? context.items
          .filter((item) => item.kind === "lesson" && item.lessonId && skipped.has(item.id))
          .map((item) => item.titleSnapshot)
      : [];

  const operations = payload.operations.filter((operation) =>
    isPathOperation(operation, goal.kind),
  );

  return {
    canApply:
      change.status === "proposed" &&
      isPathProposal({ goalKind: goal.kind, operations: payload.operations }),
    canUndo:
      hasSnapshot &&
      canUndoChange({ change, planVersion }) &&
      (operations.length > 0 ||
        (payload.operations.length === 0 &&
          (change.kind === "testedOut" || change.kind === "relearn"))),
    createdAt: change.createdAt.toISOString(),
    effect: readChangeEffect(payload),
    id: change.id,
    kind: change.kind,
    lessonsKnown: payload.lessonsSkipped ?? 0,
    ...(titles.length > 0 &&
      titles.length === payload.lessonsSkipped && { skippedLessons: titles }),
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
    return !proposesNoticeGraph(operations) && isPathProposal({ goalKind, operations });
  }

  return operations.length > 0
    ? operations.some((operation) => isPathOperation(operation, goalKind))
    : ["testedOut", "relearn", "coverageChanged", "noticeChanged"].includes(change.kind);
}

export async function readPathChangeViews(context: PlanContext) {
  const rows = await readChangesWithUndo({ planId: context.plan.id });

  const visible = rows.filter((change) => isVisiblePathChange(change, context));

  const buddyProposals = visible
    .filter((change) => change.status === "proposed" && change.tutorAnswers.length === 0)
    .map((change) =>
      toPlanChangeView({ change, goal: context.goal, planVersion: change.plan.version }),
    )
    .filter((change) => change.source === "planEdit" || change.source === "audience");

  const changes = visible
    .map((change) =>
      toPathChangeView({
        change,
        context: { ...context, plan: { ...context.plan, version: change.plan.version } },
        hasSnapshot: change.snapshot !== null,
      }),
    )
    .toSorted((a, b) => Number(b.status === "proposed") - Number(a.status === "proposed"))
    .slice(0, VISIBLE_CHANGES);

  return { changes, ...(buddyProposals.length > 0 && { buddyProposals }) };
}
