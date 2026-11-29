import { type LessonRedo, type PlanSettings } from "../planner/plan-state";

export function readLessonRedos(
  settings: Pick<PlanSettings, "lessonRedos">,
): readonly LessonRedo[] {
  return settings.lessonRedos ?? [];
}

export function addLessonRedos(
  settings: PlanSettings,
  redos: readonly Omit<LessonRedo, "completedOn" | "status">[],
): PlanSettings {
  const entries = new Map(readLessonRedos(settings).map((redo) => [redo.id, redo]));

  for (const redo of redos) {
    if (!entries.has(redo.id)) {
      entries.set(redo.id, { ...redo, status: "pending" });
    }
  }

  return entries.size > 0 ? { ...settings, lessonRedos: [...entries.values()] } : settings;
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

  return kept.length > 0 ? { ...rest, lessonRedos: kept } : rest;
}

export function getDueLessonRedos({
  day,
  redos,
}: {
  day: string;
  redos: readonly LessonRedo[];
}): LessonRedo[] {
  const used = new Set(redos.flatMap((redo) => (redo.completedOn === day ? [redo.lessonId] : [])));

  return redos.filter((redo) => {
    if (redo.status !== "pending" || redo.from > day || used.has(redo.lessonId)) {
      return false;
    }

    used.add(redo.lessonId);
    return true;
  });
}

export function listLessonRedoDates({
  days,
  redos,
}: {
  days: Iterable<string>;
  redos: readonly LessonRedo[];
}): Map<string, string> {
  let remaining = [...redos];
  const schedule = new Map<string, string>();

  for (const day of days) {
    const due = getDueLessonRedos({ day, redos: remaining });

    for (const redo of due) {
      schedule.set(redo.id, day);
    }

    remaining = remaining.filter((redo) => !schedule.has(redo.id));

    if (remaining.every((redo) => redo.status === "done")) {
      break;
    }
  }

  return schedule;
}
