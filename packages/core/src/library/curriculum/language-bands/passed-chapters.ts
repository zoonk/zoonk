import { type BandReplacement, type NewBandChapter, teachesLevel } from "./replace-band";

type Item = { chapterId: string | null; lessonId: string | null; status: string };

const FINISHED = new Set(["done", "testedOut"]);

export type PassedChapter = {
  chapter: NewBandChapter;
  /** The whole level is behind them, its script with it. */
  level?: true;
  status: "skipped" | "testedOut";
};

/**
 * Whether the learner is through the level: nothing left to do or to outline in it, and most of its
 * old chapters and lessons studied.
 */
function finishedLevel({
  band,
  items,
}: {
  band: BandReplacement;
  items: readonly Item[];
}): boolean {
  const old = new Set<string | null>(band.oldChapterIds);
  const own = items.filter((item) => item.lessonId && old.has(item.chapterId));
  const studied = own.filter((item) => FINISHED.has(item.status));

  return (
    teachesLevel(band) &&
    [...band.oldChaptersBySkill.values()].every((chapters) => chapters.length > 0) &&
    own.every((item) => item.status !== "todo") &&
    studied.length * 2 >= own.length &&
    new Set(studied.map((item) => item.chapterId)).size * 2 >= old.size
  );
}

/**
 * The new chapters a learner is past: all of them once they finished the level, or else the ones
 * whose every old chapter in their place is over, known when they finished any of it, and passed
 * over when they had skipped it all.
 */
export function listPassedChapters({
  band,
  items,
}: {
  band: BandReplacement;
  items: readonly Item[];
}): PassedChapter[] {
  if (finishedLevel({ band, items })) {
    return band.chapters.map((chapter) => ({ chapter, level: true, status: "testedOut" }));
  }

  const byChapter = Map.groupBy(
    items.filter((item) => item.lessonId),
    (item) => item.chapterId,
  );

  return band.chapters.flatMap((chapter) => {
    const own = [...band.replacedBy].flatMap(([key, chapterId]) =>
      chapterId === chapter.chapterId ? (byChapter.get(key) ?? []) : [],
    );

    if (own.length === 0 || own.some((item) => item.status === "todo")) {
      return [];
    }

    const status = own.some((item) => FINISHED.has(item.status)) ? "testedOut" : "skipped";
    return [{ chapter, status }];
  });
}
