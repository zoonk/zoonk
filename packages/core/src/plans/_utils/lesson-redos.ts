import { type LessonRedo, type PlanSettings } from "../path/plan-state";

export function readLessonRedos(
  settings: Pick<PlanSettings, "lessonRedos">,
): readonly LessonRedo[] {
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

  return entries.size > 0 ? { ...settings, lessonRedos: [...entries.values()] } : settings;
}
