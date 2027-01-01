import { type ChapterLesson } from "./chapter-turns";
import { type Closer, type SavedStop } from "./opening-chapters";

export type SavedStage = { id: number; items: (ChapterLesson & { started?: boolean })[] };

/** Saved stages with what closes them: the ones since the closer before. */
export type SavedGroup = {
  /** A lesson or the closer was started, finished or skipped, so all of it stays put. */
  begun: boolean;
  closer: (Closer & { stageId: number | null }) | null;
  stages: SavedStage[];
};

export function isReached({
  started,
  status,
}: {
  started?: boolean;
  status: Closer["status"];
}): boolean {
  return Boolean(started) || status === "done" || status === "skipped";
}

/** Everything on it was already known, so there was nothing to study. */
export function isKnownStage({ items }: { items: readonly ChapterLesson[] }): boolean {
  return items.length > 0 && items.every(({ status }) => status === "testedOut");
}

function openGroup(groups: SavedGroup[]): SavedGroup {
  const last = groups.at(-1);

  if (last && !last.closer) {
    return last;
  }

  const group: SavedGroup = { begun: false, closer: null, stages: [] };
  groups.push(group);
  return group;
}

/** Lessons added since the last cut are in no stage, so they're in no group either. */
export function listSavedGroups(saved: readonly SavedStop[]): SavedGroup[] {
  const groups: SavedGroup[] = [];

  for (const stop of saved) {
    if ("firstLessonKey" in stop) {
      const last = groups.at(-1);

      if (last && !last.closer) {
        last.closer = stop;
        last.begun ||= isReached(stop);
      }
    } else if (stop.stageId !== null) {
      const group = openGroup(groups);
      const stage = group.stages.at(-1);

      if (stage?.id === stop.stageId) {
        stage.items.push(stop);
      } else {
        group.stages.push({ id: stop.stageId, items: [stop] });
      }

      group.begun ||= isReached(stop);
    }
  }

  return groups;
}
