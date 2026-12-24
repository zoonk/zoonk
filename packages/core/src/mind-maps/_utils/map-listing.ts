import "server-only";
import { prisma } from "@zoonk/db";

/**
 * A public map gets a page in search engines once it's fit to list, its picture passed its check
 * and a second account asked for it, so one person's request never publishes a page by itself.
 */
export async function updateMindMapListing(mindMapId: string): Promise<void> {
  const map = await prisma.orm.public.MindMap.where({ id: mindMapId })
    .select("imageCheckedAt", "listable", "listedAt", "visibility")
    .first();

  if (!map || map.listedAt || !map.listable || !map.imageCheckedAt || map.visibility !== "public") {
    return;
  }

  const askers = await prisma.orm.public.LearnerMindMap.where({ mindMapId })
    .select("userId")
    .distinct("userId")
    .limit(2)
    .all();

  if (askers.length >= 2) {
    await prisma.orm.public.MindMap.where({ id: mindMapId, listedAt: null }).updateAndCount({
      listedAt: new Date(),
    });
  }
}
