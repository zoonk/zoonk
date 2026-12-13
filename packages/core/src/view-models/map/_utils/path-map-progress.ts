import "server-only";
import { type Goal } from "@zoonk/db";
import { arePhaseChallengesRequired } from "../../../checkpoints/_utils/phase-challenge-access";
import { getRequestInstant } from "../../../learner/facts/request-instant";
import { readActiveSubscription } from "../../../learner/facts/subscription";
import { countSkillStates } from "../../../learner/mastery-state";
import { loadPlanContext } from "../../../plans/_utils/plan-context";
import { loadPlanPathData } from "../../../plans/path/path-items";
import {
  getPathPhaseStates,
  isPathFinished,
  isPathLesson,
  isPathLessonFinished,
} from "../../../plans/path/path-progress";
import { type GoalMap } from "../../_utils/goal-map";

export async function readPathMapProgress({ goal, map }: { goal: Goal; map: GoalMap }) {
  const now = await getRequestInstant();

  const [path, required] = await Promise.all([
    map.savedPlan
      ? loadPlanContext({ goal, now, saved: map.savedPlan }).then((context) =>
          context ? loadPlanPathData({ context, now }) : null,
        )
      : null,
    arePhaseChallengesRequired({
      goalKind: goal.kind,
      readSubscription: readActiveSubscription,
      userId: goal.userId,
    }),
  ]);

  const items = path?.items ?? [];
  const phases = path?.phases ?? [];

  const progress = getPathPhaseStates({
    items,
    phaseChallengesRequired: required,
    phases: phases.length,
  });

  const lessonItems = items.filter((item) => isPathLesson(item));

  const areaForSkill = new Map(
    map.areas.flatMap((area) => area.skills.map((skill) => [skill.skillId, area.areaId] as const)),
  );

  const areaOf = (item: (typeof lessonItems)[number]) =>
    areaForSkill.get(item.skillId ?? "") ?? item.chapterId ?? `phase:${item.phase}`;

  const groups = Map.groupBy(lessonItems, (item) => areaOf(item));
  const pathOrder = new Map([...groups.keys()].map((id, index) => [id, index]));

  const next = lessonItems.find(
    (item) => item.phase === progress.current && item.status === "todo",
  );

  const current = next ? areaOf(next) : null;

  return {
    areas: map.areas
      .map((area) => {
        const group = groups.get(area.areaId) ?? [];
        const done = group.length > 0 && group.every((item) => isPathLessonFinished(item));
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
    finished: isPathFinished({ items, phaseChallengesRequired: required }),
    items,
    phases: phases.map((phase, index) => ({
      counts: countSkillStates(
        map.areas.filter((area) => area.phase === index).flatMap((area) => area.skills),
      ),
      index,
      name: goal.kind === "exam" ? "" : (phase.name ?? ""),
      state: progress.states[index] ?? ("upcoming" as const),
    })),
  };
}
