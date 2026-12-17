import "server-only";
import { type Goal } from "@zoonk/db";
import { getTopicAreaId } from "../../../learner/_utils/goal-plan-projection";
import { getRequestInstant } from "../../../learner/facts/request-instant";
import { loadPlanContext } from "../../../plans/_utils/plan-context";
import { isWorkFinished } from "../../../plans/_utils/work-progress";
import { loadPlanPathData } from "../../../plans/path/path-items";
import { isPathFinished, isPathLesson } from "../../../plans/path/path-stages";
import { type GoalMap } from "../../_utils/goal-map";

export async function readPathMapProgress({ goal, map }: { goal: Goal; map: GoalMap }) {
  const now = await getRequestInstant();

  const context = map.savedPlan ? await loadPlanContext({ goal, now, saved: map.savedPlan }) : null;

  const path = context ? await loadPlanPathData({ context, now }) : null;
  const items = path?.items ?? [];
  const lessonItems = items.filter((item) => isPathLesson(item));

  const areaForSkill = new Map(
    map.areas.flatMap((area) => area.skills.map((skill) => [skill.skillId, area.areaId] as const)),
  );

  const areaOf = (item: (typeof lessonItems)[number]) =>
    areaForSkill.get(item.skillId ?? "") ?? item.chapterId ?? getTopicAreaId(item.skillId ?? "");

  const groups = Map.groupBy(lessonItems, (item) => areaOf(item));
  const pathOrder = new Map([...groups.keys()].map((id, index) => [id, index]));
  const next = lessonItems.find((item) => item.status === "todo");
  const current = next ? areaOf(next) : null;

  return {
    areas: map.areas
      .map((area) => {
        const group = groups.get(area.areaId) ?? [];
        const done = group.length > 0 && group.every((item) => isWorkFinished(item.status));
        const state = done ? ("done" as const) : ("upcoming" as const);

        return {
          ...area,
          current: area.areaId === current,
          state: area.areaId === current ? ("current" as const) : state,
        };
      })
      .toSorted(
        (a, b) => (pathOrder.get(a.areaId) ?? Infinity) - (pathOrder.get(b.areaId) ?? Infinity),
      ),
    finished: isPathFinished(items),
    items,
  };
}
