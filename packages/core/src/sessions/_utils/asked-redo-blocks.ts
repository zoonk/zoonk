import { listLessonRedoDates } from "../../plans/_utils/lesson-redos";
import { type ExistingPlanItem } from "../../plans/planner/plan-items";
import { type LessonRedo, type PlanSettings } from "../../plans/planner/plan-state";
import { type PlannedBlock } from "../session-builder";

export type AskedRedos = {
  day: string;
  entries: (LessonRedo & { block?: PlannedBlock })[];
  items: readonly Pick<ExistingPlanItem, "lessonId" | "status">[];
  writingSchedule: PlanSettings["writingSchedule"];
};

export function getAskedRedoBlocks({
  askedRedos,
  minutes,
  replacesDay,
}: {
  askedRedos: AskedRedos | undefined;
  minutes: number;
  replacesDay?: boolean;
}): PlannedBlock[] {
  if (!askedRedos) {
    return [];
  }

  const { day, entries, items, writingSchedule } = askedRedos;

  const dates = listLessonRedoDates({
    days: [{ day, minutes, replacesDay }],
    items,
    settings: { lessonRedos: entries, writingSchedule },
  });

  return entries.flatMap(({ block, id }) => (block && dates.has(id) ? [block] : []));
}
