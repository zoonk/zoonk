import { isPhaseChallenge } from "../../checkpoints/_utils/challenge-reach";
import { getProduceMinutes } from "../../exams/essays/produce-block";
import { listLessonRedoDates } from "../../plans/_utils/lesson-redos";
import { type ExistingPlanItem } from "../../plans/planner/plan-items";
import { type LessonRedo, type PlanSettings } from "../../plans/planner/plan-state";
import { type PlannedBlock, type SessionBuildInput } from "../session-builder";

export type AskedRedos = {
  day: string;
  entries: (LessonRedo & { block?: PlannedBlock })[];
  items: readonly Pick<ExistingPlanItem, "lessonId" | "status">[];
  writingSchedule: PlanSettings["writingSchedule"];
};

export function getAskedRedoBlocks({
  input: { askedRedos, checkpoints, mockReplacesDay, produces },
  minutes,
}: {
  input: Pick<SessionBuildInput, "askedRedos" | "checkpoints" | "mockReplacesDay" | "produces">;
  minutes: number;
}): PlannedBlock[] {
  if (!askedRedos) {
    return [];
  }

  const { day, entries, items, writingSchedule } = askedRedos;

  const shape = {
    events: checkpoints
      .filter((checkpoint) => !isPhaseChallenge(checkpoint))
      .map(({ minutes: cost }) => ({ minutes: cost, replacesDay: false })),
    minutes,
    open: !mockReplacesDay,
    share: 1,
    writtenMinutes: getProduceMinutes(produces),
  };

  const dates = listLessonRedoDates({
    days: [{ day, shape }],
    items,
    settings: { lessonRedos: entries, writingSchedule },
  });

  return entries.flatMap(({ block, id }) => (block && dates.has(id) ? [block] : []));
}
