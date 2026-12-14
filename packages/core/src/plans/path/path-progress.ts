import { type PlanItem } from "@zoonk/db";
import { isWorkFinished } from "../_utils/work-progress";
import { LEARN_KINDS } from "../path/plan-item-rules";

type Work = Pick<PlanItem, "kind" | "phase" | "status">;

export function isPathLesson(item: Pick<PlanItem, "kind" | "status">) {
  return LEARN_KINDS.has(item.kind) && item.status !== "skipped";
}

export function isPathLessonFinished(item: Pick<PlanItem, "status">) {
  return isWorkFinished(item.status);
}

function isRequiredChallenge(item: Work, phaseChallengesRequired: boolean) {
  return phaseChallengesRequired && item.kind === "boss";
}

export function isPathFinished({
  items,
  phaseChallengesRequired,
}: {
  items: readonly Work[];
  phaseChallengesRequired: boolean;
}): boolean {
  const lessons = items.filter((item) => isPathLesson(item));

  return (
    lessons.length > 0 &&
    lessons.every((item) => isPathLessonFinished(item)) &&
    items.every(
      (item) => !isRequiredChallenge(item, phaseChallengesRequired) || isPathLessonFinished(item),
    )
  );
}

/** The open set's next lesson on the path, by its key; undefined once it's studied or gone. */
export function findOpenSetLesson<Item extends Work & { key?: string }>({
  items,
  openSetKey,
}: {
  items: readonly Item[];
  openSetKey: string | null;
}): Item | undefined {
  return items.find(
    (item) => item.key === openSetKey && isPathLesson(item) && !isPathLessonFinished(item),
  );
}

/**
 * Each phase's state, and the current one: the phase of the open set's next lesson, which can sit
 * past a lesson added earlier on the path, else the first phase with work left.
 */
export function getPathPhaseStates({
  items,
  openSetKey = null,
  phases,
  phaseChallengesRequired,
}: {
  items: readonly (Work & { key?: string })[];
  openSetKey?: string | null;
  phases: number;
  phaseChallengesRequired: boolean;
}) {
  const required = items.filter(
    (item) => isPathLesson(item) || isRequiredChallenge(item, phaseChallengesRequired),
  );

  const isPending = (item: Work) => !isPathLessonFinished(item);

  const current =
    findOpenSetLesson({ items, openSetKey })?.phase ??
    required.find((item) => isPending(item))?.phase ??
    null;

  const byPhase = Map.groupBy(required, (item) => item.phase);

  const states = Array.from({ length: phases }, (_, phase) => {
    const work = byPhase.get(phase) ?? [];

    if (work.length > 0 && !work.some((item) => isPending(item))) {
      return "done" as const;
    }

    return phase === current ? ("current" as const) : ("upcoming" as const);
  });

  return { current, states };
}
