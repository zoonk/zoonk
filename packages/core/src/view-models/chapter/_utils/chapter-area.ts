import { uniqueBy } from "@zoonk/utils/unique-by";
import { isWorkFinished } from "../../../plans/_utils/work-progress";
import { isPathLesson } from "../../../plans/path/path-stages";
import { LEARN_KINDS } from "../../../plans/path/plan-item-rules";
import { type GoalMap } from "../../_utils/goal-map";
import { findNextChapterId } from "../../_utils/next-chapter";
import { type MapArea } from "../../map/map-contract";

export type ChapterArea = Pick<MapArea, "skills" | "state"> & {
  nextChapterId: string | null;
  position: number;
};

function getItemAreaState({
  chapterId,
  map,
}: {
  chapterId: string;
  map: GoalMap;
}): MapArea["state"] {
  const learnItems = map.items.filter((item) => isPathLesson(item));
  const inChapter = learnItems.filter((item) => item.chapterId === chapterId);

  if (inChapter.length > 0 && inChapter.every((item) => isWorkFinished(item.status))) {
    return "done";
  }

  const upNext = learnItems.find((item) => item.id === map.upNextItemId);
  return upNext?.chapterId === chapterId ? "current" : "upcoming";
}

/** Use the chapter's own lessons: a shared skill's map area may include later chapters; only empty chapters inherit area state. */
function getChapterState({
  area,
  chapterId,
  map,
}: {
  area: MapArea;
  chapterId: string;
  map: GoalMap;
}): MapArea["state"] {
  const own = map.items.filter((item) => isPathLesson(item) && item.chapterId === chapterId);

  return own.length === 0 ? area.state : getItemAreaState({ chapterId, map });
}

/** Shared skills may all belong to earlier map areas; the later chapter still needs an area from its own items. */
function buildItemArea({ chapterId, map }: { chapterId: string; map: GoalMap }) {
  const inChapter = map.items.filter(
    (item) => LEARN_KINDS.has(item.kind) && item.chapterId === chapterId,
  );

  const skillIds = new Set(inChapter.flatMap((item) => item.skillIds));

  const skills = uniqueBy(
    map.areas.flatMap((area) => area.skills).filter((skill) => skillIds.has(skill.skillId)),
    (skill) => skill.skillId,
  );

  return { skills, state: getItemAreaState({ chapterId, map }) };
}

/** Returns null outside the plan; every chapter referenced by a plan item must still have a page. */
export function findChapterArea({
  chapterId,
  map,
}: {
  chapterId: string;
  map: GoalMap;
}): ChapterArea | null {
  const chapterAreas = map.areas.filter((area) => area.chapterId !== null);

  const order = [
    ...new Set([
      ...map.items.flatMap((item) => item.chapterId ?? []),
      ...chapterAreas.flatMap((area) => area.chapterId ?? []),
    ]),
  ];

  const index = order.indexOf(chapterId);

  if (index === -1) {
    return null;
  }

  const area = chapterAreas.find((candidate) => candidate.chapterId === chapterId);
  const position = index + 1;
  const nextChapterId = findNextChapterId({ chapterId, chapterIds: order, items: map.items });

  if (area) {
    return {
      nextChapterId,
      position,
      skills: area.skills,
      state: getChapterState({ area, chapterId, map }),
    };
  }

  return { ...buildItemArea({ chapterId, map }), nextChapterId, position };
}
