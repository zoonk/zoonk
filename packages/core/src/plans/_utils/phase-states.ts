import { type Goal } from "@zoonk/db";
import { type PlanPhaseView } from "../plan-view-contract";
import { PHASE_WORK_KINDS } from "../planner/plan-item-rules";
import { type ExistingPlanItem } from "../planner/plan-items";
import { type PlanPhase, type PlanSettings } from "../planner/plan-state";
import { hasPlanDeadline, isPlanOver, isTodo, withinLessonScope } from "./plan-end";
import { findShortPlanPhase, getShortPlanShape } from "./short-plan-view";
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

export function findPlanPhase({
  phaseChallengesRequired = true,
  goal,
  items,
  phases,
  settings,
  today,
}: {
  phaseChallengesRequired?: boolean;
  goal: Pick<Goal, "kind" | "targetDate">;
  items: readonly PhaseItem[];
  phases: readonly PlanPhase[];
  settings: Pick<PlanSettings, "shortMockMinutes" | "startDate">;
  today: Date;
}): number | null {
  return findShortPlanPhase({
    phases,
    progressPhase: findCurrentPhase({ items, phaseChallengesRequired, phaseCount: phases.length }),
    shape: getShortPlanShape({ goal, settings }),
    today,
  });
}

export function isPhaseFinished(items: readonly Pick<PhaseItem, "kind" | "status">[]): boolean {
  return items.every((item) => !PHASE_WORK_KINDS.has(item.kind) || isWorkFinished(item.status));
}

function getProgressState({
  current,
  finished,
  index,
}: {
  current: number | null;
  finished: boolean;
  index: number;
}) {
  if (current === null || index < current) {
    return finished ? ("done" as const) : ("unfinished" as const);
  }

  return index === current ? ("current" as const) : ("upcoming" as const);
}

type StateItem = Pick<ExistingPlanItem, "kind" | "phase" | "scheduledFor" | "status">;

/**
 * The last phase the plan reached: the learner's, or once the plan is over, the last one holding work
 * it planned or the learner finished, since a phase holding only lessons it set aside never was.
 */
function getReachedPhase({
  current,
  items,
}: {
  current: number | null;
  items: readonly StateItem[];
}): number | null {
  if (current !== null) {
    return current;
  }

  const worked = items.flatMap((item) =>
    isTodo(item) || isWorkFinished(item.status) ? [item.phase] : [],
  );

  return worked.length > 0 ? Math.max(...worked) : null;
}

/**
 * A learning phase after the one the plan reached with nothing left to do is out of the plan's
 * time, such as one a lower start left holding only the lessons it set aside. Its rows can't tell
 * whether topics were cut from it, so studying all of them doesn't make it done.
 */
function isOutOfReach({
  index,
  phase,
  reached,
  required,
}: {
  index: number;
  phase: Pick<PlanPhase, "kind">;
  reached: number | null;
  required: readonly StateItem[];
}): boolean {
  return (
    reached !== null &&
    index > reached &&
    phase.kind === "learn" &&
    !required.some((item) => isTodo(item))
  );
}

export function getPhaseStates({
  phaseChallengesRequired = true,
  currentPhase,
  goalKind,
  items: planItems,
  phases,
  studiesPastTarget = false,
  targetDate = null,
  today = null,
}: {
  phaseChallengesRequired?: boolean;
  currentPhase: number | null;
  goalKind: Goal["kind"];
  items: readonly StateItem[];
  phases: readonly Pick<PlanPhase, "challengeLeftOut" | "kind" | "later">[];
  studiesPastTarget?: boolean;
  targetDate?: Date | null;
  today?: Date | null;
}): PlanPhaseView["state"][] {
  const deadline = hasPlanDeadline({ studiesPastTarget, targetDate });
  const items = withinLessonScope({ deadline, items: planItems });

  const current = isPlanOver({
    goalKind,
    items,
    phaseChallengesRequired,
    phases,
    targetDate,
    today,
  })
    ? null
    : currentPhase;

  const reached = getReachedPhase({ current, items });

  return phases.map((phase, index) => {
    if (phase.later && index !== current) {
      return "upcoming";
    }

    const inPhase = items.filter((item) => item.phase === index);

    if (inPhase.length === 0) {
      return items.length > 0 && phase.kind !== "afterExam" && !phase.later
        ? "leftOut"
        : "upcoming";
    }

    const required = phaseChallengesRequired
      ? inPhase
      : inPhase.filter((item) => item.kind !== "boss");

    if (isOutOfReach({ index, phase, reached, required })) {
      return "leftOut";
    }

    const leftOut = phaseChallengesRequired && phase.challengeLeftOut === true;

    return getProgressState({
      current,
      finished: !phase.later && !leftOut && isPhaseFinished(required),
      index,
    });
  });
}
