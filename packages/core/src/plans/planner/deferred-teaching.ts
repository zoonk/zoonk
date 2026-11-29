import { type BuiltPlan } from "./built-plan";
import { PLAN_EPSILON } from "./plan-precision";
import { type PlanGraph } from "./plan-state";
import { type QueueUnit } from "./plan-units";
import { type DroppedUnit } from "./schedule-units";

export function listDeferredTeaching({
  dropped,
  keptStandInCuts,
}: {
  dropped: readonly DroppedUnit[];
  keptStandInCuts: readonly DroppedUnit[];
}) {
  return [
    ...dropped,
    ...keptStandInCuts.map((unit) => {
      const lessons = unit.lessons ?? 1;

      return {
        ...unit,
        lessons: lessons - Math.round((lessons * unit.fittedMinutes) / unit.minutes),
      };
    }),
  ].filter((unit) => unit.kind === "lesson" && unit.lessons !== 0);
}

export function markLaterPhases<Plan extends BuiltPlan>({
  built,
  graph,
}: {
  built: Plan;
  graph: PlanGraph;
}): Plan {
  const waiting = new Set(
    built.skillMinutes
      .filter(({ covered, total }) => covered < total - PLAN_EPSILON)
      .map(({ skillId }) => skillId),
  );

  const deferred = new Set(built.deferredTeaching?.map((unit) => unit.skillId));

  const later = new Set(
    graph.skills
      .filter(({ skillId }) => waiting.has(skillId) || deferred.has(skillId))
      .map(({ phase }) => phase),
  );

  return {
    ...built,
    phases: built.phases.map((phase, index) =>
      later.has(index) || phase.challengeLeftOut
        ? { ...phase, challengeLeftOut: undefined, endDate: null, later: true }
        : phase,
    ),
  };
}

export function asDeferredTeaching(units: readonly QueueUnit[] = []) {
  return units.map((unit) => ({
    chapterId: unit.chapterId,
    kind: unit.kind,
    lessonId: unit.lessonId,
    lessons: unit.lessons ?? 1,
    scheduledFor: null,
    skillId: unit.skillId,
    status: "todo" as const,
    titleSnapshot: unit.title,
  }));
}

export function getSavedDeferredTeaching({
  graph,
  shown,
  units,
}: {
  graph?: PlanGraph;
  shown: readonly { lessonId: string | null }[];
  units?: readonly QueueUnit[];
}) {
  const skills = graph?.skills.filter((skill) => skill.deferredLessons !== undefined) ?? [];

  if (skills.length === 0) {
    return [];
  }

  const remaining = new Map(skills.map((skill) => [skill.skillId, skill.deferredLessons ?? 0]));
  const shownLessons = new Set(shown.flatMap((item) => item.lessonId ?? []));

  const matched = asDeferredTeaching(units).flatMap((item) => {
    const skillId = item.skillId ?? "";
    const left = remaining.get(skillId) ?? 0;
    const lessons = Math.min(left, item.lessons);

    if (lessons === 0 || (item.lessonId && shownLessons.has(item.lessonId))) {
      return [];
    }

    remaining.set(skillId, left - lessons);
    return [{ ...item, lessons }];
  });

  const unnamed = skills.flatMap(({ skillId, name }) => {
    const lessons = remaining.get(skillId) ?? 0;

    return lessons > 0
      ? [
          {
            chapterId: null,
            kind: "lesson" as const,
            lessonId: null,
            lessons,
            scheduledFor: null,
            skillId,
            status: "todo" as const,
            titleSnapshot: name,
          },
        ]
      : [];
  });

  return [...matched, ...unnamed];
}
