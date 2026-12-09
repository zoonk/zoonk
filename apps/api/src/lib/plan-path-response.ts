import { type PlanPathView } from "@zoonk/core/plans/plan-path-view-contract";
import { type PlanView } from "@zoonk/core/plans/plan-view-contract";

function serializePhase({
  phase,
  previous,
}: {
  phase: PlanPathView["phases"][number];
  previous?: PlanView["phases"][number];
}) {
  return {
    ...previous,
    ...phase,
    chapters: phase.chapters.map((chapter) => {
      const previousChapter = previous?.chapters.find((entry) =>
        chapter.chapterId
          ? entry.chapterId === chapter.chapterId
          : entry.skillId === chapter.skillId,
      );

      return {
        ...previousChapter,
        ...chapter,
        nextDate: previousChapter?.nextDate ?? null,
        plannedLessons: previousChapter?.plannedLessons ?? null,
        unitCall: chapter.unitCall ?? undefined,
      };
    }),
    checkpoint: phase.checkpoint ? { ...previous?.checkpoint, ...phase.checkpoint } : null,
    name: phase.name ?? previous?.name ?? "",
  };
}

export function serializePlanPath(path: PlanPathView, previous?: PlanView) {
  const phases = new Map(previous?.phases.map((phase) => [phase.index, phase]));
  const bases = new Map(previous?.bases?.items.map((item) => [item.skillId, item]));
  const changes = new Map(previous?.changes.map((change) => [change.id, change]));

  return {
    ...previous,
    ...path,
    bases: path.bases
      ? {
          ...previous?.bases,
          ...path.bases,
          items: path.bases.items.map((item) => ({ ...bases.get(item.skillId), ...item })),
        }
      : null,
    changes: path.changes.map((change) => {
      const saved = changes.get(change.id);

      return {
        ...saved,
        ...change,
        effect: change.effect ? { ...saved?.effect, ...change.effect } : null,
      };
    }),
    numbers: { ...previous?.numbers, ...path.numbers },
    pendingRedos: path.pendingRedos.map((redo) => ({
      date: previous?.pendingRedos?.find(({ id }) => id === redo.id)?.date ?? null,
      ...redo,
    })),
    phases: path.phases.map((phase) =>
      serializePhase({ phase, previous: phases.get(phase.index) }),
    ),
  };
}
