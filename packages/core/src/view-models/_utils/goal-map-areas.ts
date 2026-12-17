import { isUuid } from "@zoonk/utils/uuid";
import { getTopicAreaId } from "../../learner/_utils/goal-plan-projection";
import { countSkillStates } from "../../learner/mastery-state";
import { type ActiveLearnBlock, findUpNextItem } from "../../plans/_utils/up-next-item";
import { isWorkFinished } from "../../plans/_utils/work-progress";
import { type PathItem } from "../../plans/path/path-item";
import { isPathLesson } from "../../plans/path/path-stages";
import { type MapArea, type MapSkill } from "../map/map-contract";

export type MapItem = Pick<
  PathItem,
  "chapterId" | "id" | "kind" | "lessonId" | "skillId" | "status"
> & { skillIds: string[] };

export type MapNode = { areaId: string; skill: MapSkill; title: string };

type AreaDetails = { courseId: string | null; title: string };

function getItemArea({ item, nodes }: { item: MapItem; nodes: ReadonlyMap<string, MapNode> }) {
  const skillArea = item.skillIds.map((skillId) => nodes.get(skillId)?.areaId).find(Boolean);
  return skillArea ?? item.chapterId ?? getTopicAreaId(item.skillId ?? "");
}

function getAreaState({
  areaId,
  currentAreaId,
  items,
}: {
  areaId: string;
  currentAreaId: string | null;
  items: readonly (MapItem & { areaId: string })[];
}): MapArea["state"] {
  if (areaId === currentAreaId) {
    return "current";
  }

  const inArea = items.filter((item) => item.areaId === areaId);
  const isDone = inArea.length > 0 && inArea.every((item) => isWorkFinished(item.status));

  return isDone ? "done" : "upcoming";
}

/** Keeps chapters with no skills; the next lesson locates the learner. */
export function buildGoalMapAreas({
  areaDetails,
  items,
  nodes,
  activeBlocks,
}: {
  areaDetails: ReadonlyMap<string, AreaDetails>;
  items: readonly MapItem[];
  nodes: readonly MapNode[];
  activeBlocks: readonly ActiveLearnBlock[];
}): { areas: MapArea[]; upNextItemId: string | null } {
  const nodesBySkill = new Map(nodes.map((node) => [node.skill.skillId, node]));

  const learnItems = items
    .filter((item) => isPathLesson(item))
    .map((item) => ({ ...item, areaId: getItemArea({ item, nodes: nodesBySkill }) }));

  const areaIds = [
    ...new Set([...learnItems.map((item) => item.areaId), ...nodes.map((node) => node.areaId)]),
  ];

  const upNext = findUpNextItem({ activeBlocks, items: learnItems });
  const currentAreaId = upNext?.areaId ?? null;

  const areas = areaIds.map((areaId): MapArea => {
    const skills = nodes.filter((node) => node.areaId === areaId);
    const details = areaDetails.get(areaId);

    return {
      areaId,
      chapterId: isUuid(areaId) ? areaId : null,
      counts: countSkillStates(skills.map((node) => node.skill)),
      courseId: details?.courseId ?? null,
      current: areaId === currentAreaId,
      skills: skills.map((node) => node.skill),
      state: getAreaState({ areaId, currentAreaId, items: learnItems }),
      title: details?.title || skills[0]?.title || "",
    };
  });

  return { areas, upNextItemId: upNext?.id ?? null };
}
