import "server-only";
import { prisma } from "@zoonk/db";

/**
 * A public map gets a page in search engines once it's fit to list, its picture passed its check
 * and a second account asked for it, so one person's request never publishes a page by itself.
 */
export async function updateMindMapListing(mindMapId: string): Promise<void> {
  const map = await prisma.mindMap.findUnique({
    select: { imageCheckedAt: true, listable: true, listedAt: true, visibility: true },
    where: { id: mindMapId },
  });

  if (!map || map.listedAt || !map.listable || !map.imageCheckedAt || map.visibility !== "public") {
    return;
  }

  const askers = await prisma.learnerMindMap.findMany({
    distinct: ["userId"],
    select: { userId: true },
    take: 2,
    where: { mindMapId },
  });

  if (askers.length >= 2) {
    await prisma.mindMap.updateMany({
      data: { listedAt: new Date() },
      where: { id: mindMapId, listedAt: null },
    });
  }
}
