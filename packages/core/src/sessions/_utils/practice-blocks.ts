import { type Goal } from "@zoonk/db";
import { getLanguageName } from "@zoonk/utils/languages";
import { getSkillArea } from "../../plans/planner/graph-areas";
import { type PlanGraph } from "../../plans/planner/plan-state";
import { type PracticeItem } from "./load-practice";

export type PracticeTopic = { area: string; name: string };

/** A language goal's one area is its course's title, which can name a variety ("American English"), so its practice names the language. */
export function getPlanTopics({
  goal,
  graph,
}: {
  goal: Pick<Goal, "kind" | "language" | "targetLanguage"> | null;
  graph: PlanGraph;
}): Map<string, PracticeTopic> {
  const language =
    goal?.kind === "language" && goal.targetLanguage
      ? getLanguageName({ targetLanguage: goal.targetLanguage, userLanguage: goal.language })
      : null;

  return new Map(
    graph.skills.map((skill) => [
      skill.skillId,
      { area: language ?? getSkillArea({ graph, skill }), name: skill.name },
    ]),
  );
}

function byCount(names: readonly string[]): [string, number][] {
  const counts = Map.groupBy(names, (name) => name);

  return [...counts]
    .map(([name, list]): [string, number] => [name, list.length])
    .toSorted(([, a], [, b]) => b - a);
}

/** A second area counts only when it has at least half as many questions as the first; topics come most asked first. */
export function getPracticeLabels({
  items,
  topics,
}: {
  items: readonly Pick<PracticeItem, "skillId">[];
  topics: ReadonlyMap<string, PracticeTopic>;
}): { areas: string[]; topics: string[] } {
  const known = items.flatMap((item) => topics.get(item.skillId) ?? []);
  const areas = byCount(known.map((topic) => topic.area).filter(Boolean));
  const most = areas[0]?.[1] ?? 0;

  return {
    areas: areas.slice(0, 2).flatMap(([area, count]) => (count * 2 >= most ? [area] : [])),
    topics: byCount(known.map((topic) => topic.name)).map(([name]) => name),
  };
}
