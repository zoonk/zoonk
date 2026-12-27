import "server-only";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { asc, db, sql } from "@zoonk/db";
import { findMadeMindMaps } from "./_utils/made-mind-maps";

export type AdminMindMap = NonNullable<Awaited<ReturnType<typeof getMindMap>>>;

export async function getMindMap(id: string) {
  "use cache: private";
  await requireAdminRouteAccess();

  const [map] = await findMadeMindMaps(sql`WHERE map.id = ${id}::uuid`);

  if (!map) {
    return null;
  }

  const { chapterId, makerId } = map;

  const [maker, chapter, request] = await Promise.all([
    makerId
      ? db.query.users.findFirst({
          columns: { email: true, id: true, isAnonymous: true, name: true, username: true },
          where: { id: makerId },
        })
      : undefined,
    chapterId
      ? db.query.chapters.findFirst({
          columns: { id: true },
          where: { id: chapterId },
          with: { homeCourse: { columns: { id: true, title: true } } },
        })
      : undefined,
    makerId && !chapterId
      ? db.query.learnerMindMaps.findFirst({
          columns: { words: true },
          orderBy: (row) => [asc(row.createdAt), asc(row.id)],
          where: { mindMapId: id, origin: "made", userId: makerId },
        })
      : undefined,
  ]);

  return { ...map, course: chapter?.homeCourse ?? null, maker, words: request?.words ?? null };
}
