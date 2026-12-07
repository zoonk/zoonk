import { keepPhaseEnds } from "./kept-phase-ends";
import { type QueueUnit } from "./plan-units";
import {
  type PlanDay,
  getCumulativeCapacity,
  makeOutcomeRoom,
  scheduleUnits,
} from "./schedule-units";

function dropsOutcome(schedule: { dropped: readonly QueueUnit[] }): boolean {
  return schedule.dropped.some((unit) => unit.outcome && !unit.depth);
}

export function scheduleKeepingEnds({
  days,
  ends,
  prerequisites,
  units,
}: {
  days: readonly PlanDay[];
  ends: ReadonlyMap<number, Date>;
  prerequisites: ReadonlyMap<string, readonly string[]>;
  units: readonly QueueUnit[];
}) {
  const kept = scheduleUnits({ days, prerequisites, units: keepPhaseEnds({ days, ends, units }) });

  if (ends.size === 0 || !dropsOutcome(kept)) {
    return kept;
  }

  const room = makeOutcomeRoom({ cumulative: getCumulativeCapacity(days), prerequisites, units });

  const roomy = scheduleUnits({
    days,
    prerequisites,
    units: keepPhaseEnds({ days, ends, units: room.kept }),
  });

  if (dropsOutcome(roomy)) {
    return kept;
  }

  return {
    ...roomy,
    dropped: [...room.leftOut.map((unit) => ({ ...unit, fittedMinutes: 0 })), ...roomy.dropped],
  };
}
