import "server-only";
import { db } from "@zoonk/db";
import { type MissionPick } from "./catalog";

/** Language unit titles may require the library because their plan skills do not carry them. */
export async function withChapterTitles(picks: readonly MissionPick[]): Promise<MissionPick[]> {
  const ids = [
    ...new Set(
      picks.flatMap((pick) =>
        pick.anchor.chapterId && !pick.detail?.chapterTitle ? [pick.anchor.chapterId] : [],
      ),
    ),
  ];

  const chapters =
    ids.length > 0
      ? await db.query.chapters.findMany({
          columns: { id: true, title: true },
          where: { id: { in: [...ids] } },
        })
      : [];

  return picks.map((pick) => {
    const title = pick.detail?.chapterTitle
      ? undefined
      : chapters.find((chapter) => chapter.id === pick.anchor.chapterId)?.title;

    return title ? { ...pick, detail: { ...pick.detail, chapterTitle: title } } : pick;
  });
}
