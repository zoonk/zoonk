import { getGoalPlan } from "@zoonk/core/plans/get-goal-plan";
import { type PathChangeView, type PlanPathView } from "@zoonk/core/plans/plan-path-view-contract";
import { type PlanView } from "@zoonk/core/plans/plan-view-contract";

function serializePhase({
  phase,
  previous,
}: {
  phase: PlanPathView["phases"][number];
  previous?: PlanView["phases"][number];
}) {
  return {
    chapterCount: phase.chapters.length,
    endDate: null,
    hours: 0,
    mocks: { count: 0, nextDate: null },
    notPlannedReason: null,
    short: null,
    startDate: null,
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
    checkpoint: phase.checkpoint
      ? { date: null, when: "queued" as const, ...previous?.checkpoint, ...phase.checkpoint }
      : null,
    name: phase.name ?? previous?.name ?? "",
  };
}

export function serializePlanPath(path: PlanPathView, previous?: PlanView) {
  const phases = new Map(previous?.phases.map((phase) => [phase.index, phase]));
  const bases = new Map(previous?.bases?.items.map((item) => [item.skillId, item]));

  return {
    ...previous,
    ...path,
    bases: path.bases
      ? {
          daysLeft: previous?.bases?.daysLeft ?? null,
          ...path.bases,
          items: path.bases.items.map((item) => ({
            ...item,
            minutes: bases.get(item.skillId)?.minutes ?? { deep: 0, essential: 0, quick: 0 },
          })),
        }
      : null,
    changes: path.changes.map((change) => serializePathChange(change, previous)),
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

export function serializePathEffect(
  effect: PathChangeView["effect"],
  previous?: PlanView["changes"][number]["effect"],
) {
  return effect ? { endDateAfter: null, endDateBefore: null, ...previous, ...effect } : null;
}

function serializePathChange(change: PathChangeView, previous?: PlanView) {
  const old = previous?.changes.find(({ id }) => id === change.id);

  return {
    behind: null,
    days: null,
    seen: false,
    todaySession: null,
    ...old,
    ...change,
    effect: serializePathEffect(change.effect, old?.effect),
    examDocument: previous?.examDocument ?? "notice",
    lessonsSkipped: change.lessonsKnown,
    quote: change.quote ?? "",
  };
}

export async function readPathChangeResponse(goalId: string, change: PathChangeView | null) {
  if (!change) {
    return null;
  }

  const previous = await getGoalPlan(goalId);
  return serializePathChange(change, previous.status === "ready" ? previous.plan : undefined);
}
