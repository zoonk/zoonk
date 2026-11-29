import { type LessonRedo, type PlanSettings } from "../planner/plan-state";

export function readLessonRedos(settings: PlanSettings): readonly LessonRedo[] {
  return settings.lessonRedos ?? [];
}

export function addLessonRedos(
  settings: PlanSettings,
  redos: readonly Omit<LessonRedo, "status">[],
): PlanSettings {
  const entries = new Map(readLessonRedos(settings).map((redo) => [redo.id, redo]));

  for (const redo of redos) {
    if (!entries.has(redo.id)) {
      entries.set(redo.id, { ...redo, status: "pending" });
    }
  }

  return entries.size ? { ...settings, lessonRedos: [...entries.values()] } : settings;
}

export function removeLessonRedos(
  settings: PlanSettings,
  { changeId }: { changeId: string },
): PlanSettings {
  if (!settings.lessonRedos) {
    return settings;
  }

  const { lessonRedos, ...rest } = settings;
  const kept = lessonRedos.filter((redo) => redo.changeId !== changeId || redo.status === "done");

  return kept.length ? { ...rest, lessonRedos: kept } : rest;
}
