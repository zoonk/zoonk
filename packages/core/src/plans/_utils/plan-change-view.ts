import "server-only";
import { type Goal, type PlanChange } from "@zoonk/db";
import { getExamDocument } from "../../exams/exam-document";
import { isPathOperation, isPathProposal } from "../path/path-operations";
import { OWN_LEVEL_SOURCE } from "../plan-change-sources";
import { type PlanChangeView } from "../plan-view-contract";
import { isUndoableChange, parsePlanChangePayload, readChangeEffect } from "./plan-change-payload";
import { getPathQuote } from "./plan-change-quote";
import { type PlanChangeRow } from "./read-plan-changes";

/**
 * The app words changes from these sources itself: a model's summary of the learner's words can
 * claim more than the change does.
 */
const LEARNER_FACING_SOURCES = new Set([
  "audience",
  "learner",
  "mock",
  OWN_LEVEL_SOURCE,
  "planEdit",
  "preparation",
  "system",
]);

export function canUndoChange({
  change,
  planVersion,
}: {
  change: Pick<PlanChange, "kind" | "payload" | "status">;
  planVersion: number;
}): boolean {
  return (
    isUndoableChange(change) && parsePlanChangePayload(change.payload).versionAfter === planVersion
  );
}

export const changeGoalSelect = { columns: { kind: true, targetLanguage: true } } as const;

export function toPlanChangeView({
  change,
  goal,
  planVersion,
}: {
  change: PlanChangeRow;
  goal: Pick<Goal, "kind" | "targetLanguage">;
  planVersion: number;
}): PlanChangeView {
  const payload = parsePlanChangePayload(change.payload);

  return {
    // Accepting works the change out again and asks again when its numbers moved.
    canApply:
      change.status === "proposed" &&
      isPathProposal({ goalKind: goal.kind, operations: payload.operations }),
    canUndo: canUndoChange({ change, planVersion }),
    createdAt: change.createdAt.toISOString(),
    ...(payload.deepen && { deepen: payload.deepen }),
    effect: readChangeEffect(payload),
    examDocument: getExamDocument(goal),
    id: change.id,
    kind: change.kind,
    lessonsKnown: payload.lessonsSkipped ?? 0,
    officialDate: payload.officialDate,
    operations: payload.operations.filter(
      (operation) => isPathOperation(operation, goal.kind) && operation.kind !== "setPractice",
    ),
    quote: getPathQuote(payload.pathEffect),
    reason: LEARNER_FACING_SOURCES.has(payload.source) || !change.reason ? null : change.reason,
    source: payload.source,
    status: change.status,
  };
}
