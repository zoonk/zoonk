import "server-only";
import { isDeepStrictEqual } from "node:util";
import { db, matching, tables } from "@zoonk/db";
import { type PlanSnapshot, parsePlanSnapshot } from "./plan-snapshot";

/** `lastStage` is the plan's own now, so a snapshot older than `stageId` never takes an id it gave. */
export async function loadPlanSnapshot({
  changeId,
  lastStage,
}: {
  changeId: string;
  lastStage: number;
}): Promise<PlanSnapshot | null> {
  const stored = await db.query.planChangeSnapshots.findFirst({ where: { changeId } });
  return stored ? parsePlanSnapshot(stored.plan, { lastStage }) : null;
}

function listIds(
  snapshot: PlanSnapshot,
  pick: (item: PlanSnapshot["items"][number]) => string | null,
): string[] {
  return [...new Set(snapshot.items.flatMap((item) => pick(item) ?? []))];
}

export async function canRestore(snapshot: PlanSnapshot): Promise<boolean> {
  const lessonIds = listIds(snapshot, (item) => item.lessonId);
  const chapterIds = listIds(snapshot, (item) => item.chapterId);
  const skillIds = listIds(snapshot, (item) => item.skillId);

  const counts = await Promise.all([
    db.$count(tables.lessons, matching.lessons({ id: { in: [...lessonIds] } })),
    db.$count(tables.chapters, matching.chapters({ id: { in: [...chapterIds] } })),
    db.$count(tables.skills, matching.skills({ id: { in: [...skillIds] } })),
  ]);

  return isDeepStrictEqual(counts, [lessonIds.length, chapterIds.length, skillIds.length]);
}
