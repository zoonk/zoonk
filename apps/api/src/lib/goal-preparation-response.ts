import {
  type GoalPreparationResult,
  type PathGoalPreparationResult,
} from "@zoonk/core/preparation/get-goal-preparation";

type PathPreparation = Extract<PathGoalPreparationResult, { status: "ready" }>["preparation"];
type Preparation = Extract<GoalPreparationResult, { status: "ready" }>["preparation"];

export function serializePathPreparation(path: PathPreparation, previous?: Preparation | null) {
  const areas = new Map(previous?.areas.map((area) => [area.areaId, area]));

  return {
    ...previous,
    ...path,
    areas: path.areas.map((area) => ({ ...areas.get(area.areaId), ...area })),
  };
}
