import "server-only";
import { db } from "@zoonk/db";
import { getStageTitle, loadStageCards } from "../../plans/_utils/stage-view";
import { type PathItem } from "../../plans/path/path-item";
import { listStages } from "../../plans/path/stages";
import { type MissionPick } from "./catalog";

/** The name of the stage that holds the pick's lessons. */
async function loadStageName({
  items,
  pick,
}: {
  items: readonly PathItem[];
  pick: MissionPick;
}): Promise<string | undefined> {
  const stages = listStages(items);

  const stage = stages.find(({ lessons }) =>
    lessons.some(({ lessonId }) => lessonId && pick.anchor.lessonIds?.includes(lessonId)),
  );

  return (
    stage &&
    getStageTitle({
      cards: await loadStageCards({ graph: { skills: [] }, shown: [stage], stages }),
      lessons: stage.lessons,
    })
  );
}

/** Language unit titles may require the library because their plan skills do not carry them. */
async function loadUnitName({ anchor: { chapterId } }: MissionPick): Promise<string | undefined> {
  const chapter = chapterId
    ? await db.query.chapters.findFirst({ columns: { title: true }, where: { id: chapterId } })
    : null;

  return chapter?.title;
}

/** A call's mission names its unit, and the one to finish a stage names the stage. */
export function withMissionTitles({
  items,
  picks,
}: {
  items: readonly PathItem[];
  picks: readonly MissionPick[];
}): Promise<MissionPick[]> {
  return Promise.all(
    picks.map(async (pick) => {
      if (pick.detail?.chapterTitle) {
        return pick;
      }

      const title =
        pick.kind === "finishChapter"
          ? await loadStageName({ items, pick })
          : await loadUnitName(pick);

      return title ? { ...pick, detail: { ...pick.detail, chapterTitle: title } } : pick;
    }),
  );
}
