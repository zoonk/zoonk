import "server-only";
import { type ContentStage, type ContentWritingState } from "@zoonk/db";
import { SHARED_LIBRARY } from "@zoonk/db/school-models";
import { type ItemPiece } from "../../library/official-units/claim-writing";
import { listReadyLessons } from "../../library/official-units/ready-lessons";
import { listClaimed } from "../../library/official-units/writing-rows";
import { readSharedLibrary } from "../access/shared-library";
import { IS_READY } from "../library/plan-content";

/** `none`: nobody has written it and nobody is. */
type PieceState = ContentWritingState | "none";
export type ItemState = Record<ItemPiece, PieceState>;

export type AskedState = { itemIds: string[]; language: string; stage: ContentStage | null };

/** What was stored, whoever wrote it: our seeds and what our team brings have no `ContentWriting`. */
async function listStored({ itemIds, language, stage }: AskedState) {
  const { links, plans, tasks } = await readSharedLibrary(async (db) => ({
    links: await db.curriculumItemLesson.findMany({
      select: { itemId: true, lessonId: true },
      where: { checkedAt: { not: null }, itemId: { in: itemIds }, schoolId: SHARED_LIBRARY },
    }),
    plans: await db.teachingPlan.findMany({
      select: { itemIds: true },
      where: {
        ...IS_READY,
        itemIds: { hasSome: itemIds },
        language,
        schoolId: SHARED_LIBRARY,
        stage,
      },
    }),
    tasks: await db.writingTask.findMany({
      select: { itemId: true },
      where: { ...IS_READY, itemId: { in: itemIds }, language, schoolId: SHARED_LIBRARY, stage },
    }),
  }));

  const ready = new Set(
    await listReadyLessons({ language, lessonIds: links.map(({ lessonId }) => lessonId), stage }),
  );

  return {
    classPlan: new Set(plans.flatMap((plan) => plan.itemIds)),
    lessons: new Set(links.flatMap((link) => (ready.has(link.lessonId) ? [link.itemId] : []))),
    writingTask: new Set(tasks.map(({ itemId }) => itemId)),
  } satisfies Record<ItemPiece, Set<string>>;
}

/** How far each item is, for one age and language: what's stored, then what somebody is writing. */
export async function readContentState(asked: AskedState): Promise<Map<string, ItemState>> {
  const { itemIds } = asked;
  const [stored, rows] = await Promise.all([listStored(asked), listClaimed(asked)]);

  return new Map(
    itemIds.map((itemId) => {
      const claimed = (piece: ItemPiece) =>
        rows.find((row) => row.itemId === itemId && row.piece === piece)?.state;

      const has = (piece: ItemPiece) => (stored[piece].has(itemId) ? "written" : undefined);

      return [
        itemId,
        {
          classPlan: has("classPlan") ?? claimed("classPlan") ?? "none",
          // One of its lessons can be opened before the others are done, so whoever writes them says when.
          lessons: claimed("lessons") ?? has("lessons") ?? "none",
          writingTask: has("writingTask") ?? claimed("writingTask") ?? "none",
        },
      ];
    }),
  );
}
