import "server-only";
import { db, eq, matching, tables } from "@zoonk/db";

/**
 * A public map gets a page in search engines once it's fit to list, its picture passed its check
 * and a second account asked for it, so one person's request never publishes a page by itself.
 */
export async function updateMindMapListing(mindMapId: string): Promise<void> {
  const map = await db.query.mindMaps.findFirst({
    columns: { imageCheckedAt: true, listable: true, listedAt: true, visibility: true },
    where: { id: mindMapId },
  });

  if (!map || map.listedAt || !map.listable || !map.imageCheckedAt || map.visibility !== "public") {
    return;
  }

  const askers = await db
    .selectDistinct({ userId: tables.learnerMindMaps.userId })
    .from(tables.learnerMindMaps)
    .where(eq(tables.learnerMindMaps.mindMapId, mindMapId))
    .limit(2);

  if (askers.length >= 2) {
    await db
      .update(tables.mindMaps)
      .set({ listedAt: new Date() })
      .where(matching.mindMaps({ id: mindMapId, listedAt: { isNull: true } }));
  }
}
