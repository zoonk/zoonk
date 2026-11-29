import { toMinutes } from "../../sessions/block-minutes";
import { type ExistingPlanItem } from "../planner/plan-items";
import { type LessonRedo, type PlanSettings } from "../planner/plan-state";
import { type LessonCapacityShape, getLessonCapacity } from "../planner/schedule-units";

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
  const kept = lessonRedos.filter((redo) => redo.id !== changeId || redo.status === "done");

  return kept.length > 0 ? { ...rest, lessonRedos: kept } : rest;
}

type RedoDay = { day: string; shape: LessonCapacityShape };

export function listLessonRedoDates({
  days,
  items = [],
  settings,
}: {
  days: Iterable<RedoDay>;
  items?: readonly Pick<ExistingPlanItem, "lessonId" | "status">[];
  settings: Pick<PlanSettings, "lessonRedos" | "writingSchedule">;
}): Map<string, string> {
  const dates = new Map<string, string>();
  const redos = readLessonRedos(settings);

  if (redos.length === 0) {
    return dates;
  }

  const upcoming = new Set(
    items.flatMap(({ lessonId, status }) => (lessonId && status === "todo" ? [lessonId] : [])),
  );

  const pending = redos.filter((redo) => redo.status === "pending" && !upcoming.has(redo.lessonId));

  const completed = Map.groupBy(
    redos.filter((redo) => redo.status === "done"),
    (redo) => redo.completedOn,
  );

  const tests = new Set(
    settings.writingSchedule?.flatMap(({ date, test }) => (test ? [date] : [])),
  );

  for (const { day, shape } of days) {
    if (dates.size === pending.length) {
      break;
    }

    const minutes = getLessonCapacity({ shape });

    if (minutes > 0 && !tests.has(day)) {
      const done = completed.get(day) ?? [];
      const used = new Set(done.map(({ lessonId }) => lessonId));

      const budget = {
        left: minutes - done.reduce((sum, redo) => sum + toMinutes(redo.minutes), 0),
      };

      for (const redo of pending) {
        const cost = toMinutes(redo.minutes);

        if (
          cost <= budget.left &&
          !dates.has(redo.id) &&
          redo.from <= day &&
          !used.has(redo.lessonId)
        ) {
          dates.set(redo.id, day);
          used.add(redo.lessonId);
          budget.left -= cost;
        }
      }
    }
  }

  return dates;
}
