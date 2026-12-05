import {
  type GoalTutorPlanChangeEffect,
  type GoalTutorPlanChangeResult,
} from "@zoonk/ai/tasks/tutor/goal-tutor-cards";
import { WEEKDAYS, describePlanOperation } from "../../plans/_utils/describe-plan-operation";
import { type PlanChangeView } from "../../plans/plan-view-contract";
import { type proposeTutorPlanChange } from "../propose-tutor-plan-change";

/** The card's own facts, so the answer never claims more than the change. */
function describeChange(change: PlanChangeView): string {
  const moved = change.effect?.weeklyEvents;

  return [
    ...change.operations.map((operation) => describePlanOperation(operation)),
    moved &&
      `weekly ${moved.kind}s move from ${WEEKDAYS[moved.before]} to ${WEEKDAYS[moved.after]}`,
  ]
    .filter(Boolean)
    .join("; ");
}

/**
 * The card's one count, or none when topics leave and name the change instead: a count beside a
 * request to take a subject out reads backwards ("removes 115 lessons and adds 151").
 */
function toLessonCount(
  effect: NonNullable<PlanChangeView["effect"]>,
): NonNullable<GoalTutorPlanChangeEffect>["lessonCount"] {
  const net = effect.lessonsAdded - effect.lessonsRemoved;

  if (net === 0 || (effect.topicsLeftOut ?? []).length > 0) {
    return undefined;
  }

  return {
    count: Math.abs(net),
    kind: net > 0 ? "more" : "fewer",
    ...(effect.lessonsAddedEstimated && { estimated: true }),
  };
}

/** An end the change doesn't move isn't said: the card never mentions it. */
function toModelEffect(effect: PlanChangeView["effect"]): GoalTutorPlanChangeEffect {
  if (!effect) {
    return null;
  }

  const {
    areaEnds,
    areaStarts,
    lessonsAdded: _added,
    lessonsAddedEstimated: _estimated,
    lessonsRemoved: _removed,
    weeklyEvents: _said,
    ...rest
  } = effect;

  const endMoves = effect.endDateAfter !== effect.endDateBefore;
  const lessonCount = toLessonCount(effect);

  return {
    ...rest,
    endDateAfter: endMoves ? effect.endDateAfter : null,
    endDateBefore: endMoves ? effect.endDateBefore : null,
    ...(lessonCount && { lessonCount }),
    ...(areaStarts && {
      areaStarts: areaStarts.map((start) => ({
        area: start.area,
        firstLessonNow: start.before,
        firstLessonWithChange: start.after,
        ...(start.leftOut && { notInPlanByDate: true }),
        ...(start.minutes && { fitsAtDailyMinutes: start.minutes }),
        ...(start.date && { fitsByEndDate: start.date }),
      })),
    }),
    ...(areaEnds && {
      areaEnds: areaEnds.map((end) => ({
        area: end.area,
        lastLessonNow: end.before,
        lastLessonWithChange: end.after,
        ...(end.lessonsGained !== undefined && { lessonsGained: end.lessonsGained }),
      })),
    }),
  };
}

export function toPlanChangeModelResult(
  result: Awaited<ReturnType<typeof proposeTutorPlanChange>>,
): GoalTutorPlanChangeResult {
  switch (result.status) {
    case "proposed":
      if (result.change.deepen) {
        return {
          keptArea: result.change.deepen.keptArea,
          leftOut: result.leftOut,
          status: "deepening",
          topic: result.change.deepen.topic,
        };
      }

      return {
        cautions: result.cautions,
        changes: describeChange(result.change),
        effect: toModelEffect(result.change.effect),
        leftOut: result.leftOut,
        officialExamDate: result.change.officialDate,
        status: "proposed",
      };
    case "invalid":
      return { leftOut: result.leftOut, reason: result.error, status: "notPossible" };
    case "unchanged":
      return {
        leftOut: result.leftOut,
        minutes: result.minutes,
        ...(result.date && { date: result.date }),
        ...(result.plannedTopic && { plannedTopic: result.plannedTopic }),
        reason: result.reason,
        status: "unchanged",
      };
    case "notReady":
    case "notUnderstood":
      return { status: result.status };
    case "notFound":
    case "unauthorized":
      return { reason: "unavailable", status: "notPossible" };
    default:
      return result satisfies never;
  }
}
