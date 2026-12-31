import {
  type GoalTutorPlanChangeEffect,
  type GoalTutorPlanChangeResult,
} from "@zoonk/ai/tasks/tutor/goal-tutor-cards";
import { describePlanOperation } from "../../plans/_utils/describe-plan-operation";
import { type PlanChangeView } from "../../plans/plan-view-contract";
import { type proposeTutorPlanChange } from "../propose-tutor-plan-change";

/** The card's own facts, so the answer never claims more than the change. */
function describeChange(change: PlanChangeView): string {
  return change.operations.map((operation) => describePlanOperation(operation)).join("; ");
}

function toModelEffect(effect: PlanChangeView["effect"]): GoalTutorPlanChangeEffect {
  if (!effect) {
    return null;
  }

  const net = effect.lessonsAdded - effect.lessonsRemoved;

  return {
    ...(effect.chapters && { chapters: effect.chapters }),
    ...(net !== 0 && { lessonCount: { count: Math.abs(net), kind: net > 0 ? "more" : "fewer" } }),
    topics: effect.topics,
  };
}

export function toPlanChangeModelResult(
  result: Awaited<ReturnType<typeof proposeTutorPlanChange>>,
): GoalTutorPlanChangeResult {
  switch (result.status) {
    case "proposed":
      if (result.change.deepen) {
        return {
          entries: result.entries,
          keptArea: result.change.deepen.keptArea,
          status: "deepening",
          topic: result.change.deepen.topic,
        };
      }

      return {
        cautions: result.cautions,
        changes: describeChange(result.change),
        effect: toModelEffect(result.change.effect),
        entries: result.entries,
        officialExamDate: result.change.officialDate,
        status: "proposed",
      };
    case "invalid":
      return { entries: result.entries, reason: result.error, status: "notPossible" };
    case "unchanged":
      return {
        entries: result.entries,
        ...(result.plannedTopic && { plannedTopic: result.plannedTopic }),
        reason: result.reason,
        status: "unchanged",
      };
    case "notUnderstood":
      return { ...(result.entries && { entries: result.entries }), status: "notUnderstood" };
    case "notReady":
      return { status: result.status };
    case "notFound":
    case "unauthorized":
      return { reason: "unavailable", status: "notPossible" };
    default:
      return result satisfies never;
  }
}
