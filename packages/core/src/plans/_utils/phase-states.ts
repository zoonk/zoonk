import { PHASE_WORK_KINDS } from "../path/plan-item-rules";
import { type ExistingPlanItem } from "../path/plan-items";
import { isWorkFinished } from "./work-progress";

type PhaseItem = Pick<ExistingPlanItem, "chapterId" | "kind" | "lessonId" | "phase" | "status">;

/** `loadCurrentPhases` is its SQL twin: change both together. */
export function findCurrentPhase({
  phaseChallengesRequired = true,
  items,
  phaseCount,
}: {
  phaseChallengesRequired?: boolean;
  items: readonly PhaseItem[];
  phaseCount: number;
}): number | null {
  const left = items.flatMap((item) =>
    item.status === "todo" &&
    PHASE_WORK_KINDS.has(item.kind) &&
    (item.kind !== "boss" || phaseChallengesRequired)
      ? [item.phase]
      : [],
  );

  if (left.length > 0) {
    return Math.min(...left);
  }

  return phaseCount > 0 && items.length > 0 ? phaseCount - 1 : null;
}

export function isPhaseFinished(items: readonly Pick<PhaseItem, "kind" | "status">[]): boolean {
  return items.every((item) => !PHASE_WORK_KINDS.has(item.kind) || isWorkFinished(item.status));
}
