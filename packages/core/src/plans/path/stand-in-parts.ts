import { isStandInUnit } from "./plan-item-rules";
import { DEFAULT_LESSON_MINUTES, type QueueUnit } from "./plan-units";

export function splitStandIns(units: readonly QueueUnit[]): QueueUnit[] {
  return units.flatMap((unit) => {
    if (!isStandInUnit(unit)) {
      return [unit];
    }

    const parts = Math.max(1, unit.lessons ?? Math.round(unit.minutes / DEFAULT_LESSON_MINUTES));

    if (parts === 1) {
      return [unit];
    }

    return Array.from({ length: parts }, () => ({
      ...unit,
      lessons: 1,
      minutes: unit.minutes / parts,
    }));
  });
}
