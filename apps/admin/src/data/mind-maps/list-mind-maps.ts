import "server-only";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { db, sql } from "@zoonk/db";
import { countMadeMindMaps, findMadeMindMaps } from "./_utils/made-mind-maps";

async function cachedListMindMaps(limit: number, offset: number) {
  "use cache: private";
  await requireAdminRouteAccess();

  const [maps, total] = await Promise.all([
    findMadeMindMaps(sql`ORDER BY "madeAt" DESC, map.id DESC LIMIT ${limit} OFFSET ${offset}`),
    countMadeMindMaps(),
  ]);

  const makers = await db.query.users.findMany({
    columns: { email: true, id: true, image: true, isAnonymous: true, name: true, username: true },
    where: { id: { in: maps.flatMap((map) => map.makerId ?? []) } },
  });

  const makerById = new Map(makers.map((maker) => [maker.id, maker]));

  return {
    maps: maps.map((map) => ({
      ...map,
      maker: map.makerId ? makerById.get(map.makerId) : undefined,
    })),
    total,
  };
}

export type ListedMindMap = Awaited<ReturnType<typeof listMindMaps>>["maps"][number];

export async function listMindMaps({ limit, offset }: { limit: number; offset: number }) {
  return cachedListMindMaps(limit, offset);
}
