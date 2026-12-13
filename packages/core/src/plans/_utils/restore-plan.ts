import "server-only";
import { isDeepStrictEqual } from "node:util";
import { prisma } from "@zoonk/db";
import { type PlanSnapshot, parsePlanSnapshot } from "./plan-snapshot";

export async function loadPlanSnapshot(changeId: string): Promise<PlanSnapshot | null> {
  const stored = await prisma.planChangeSnapshot.findUnique({ where: { changeId } });
  return stored ? parsePlanSnapshot(stored.plan) : null;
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
    prisma.lesson.count({ where: { id: { in: lessonIds } } }),
    prisma.chapter.count({ where: { id: { in: chapterIds } } }),
    prisma.skill.count({ where: { id: { in: skillIds } } }),
  ]);

  return isDeepStrictEqual(counts, [lessonIds.length, chapterIds.length, skillIds.length]);
}
