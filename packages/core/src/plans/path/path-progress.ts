import { LEARN_KINDS } from "../planner/plan-item-rules";
import { type PathItem } from "./path-item";

type Work = Pick<PathItem, "kind" | "phase" | "status">;

export function isPathLesson(item: Pick<PathItem, "kind" | "status">) {
  return LEARN_KINDS.has(item.kind) && item.status !== "skipped";
}

export function isPathLessonFinished(item: Pick<PathItem, "status">) {
  return item.status === "done" || item.status === "testedOut";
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
      (item) => !isRequiredChallenge(item, phaseChallengesRequired) || item.status === "done",
    )
  );
}

export function getPathPhaseStates({
  items,
  phases,
  phaseChallengesRequired,
}: {
  items: readonly Work[];
  phases: number;
  phaseChallengesRequired: boolean;
}) {
  const required = items.filter(
    (item) => isPathLesson(item) || isRequiredChallenge(item, phaseChallengesRequired),
  );

  const isPending = (item: Work) =>
    item.kind === "boss" ? item.status !== "done" : !isPathLessonFinished(item);

  const current = required.find((item) => isPending(item))?.phase ?? null;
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
