import "server-only";
import { matchingAny } from "@/data/_utils/matching-any";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import {
  type Filter,
  type LibraryVisibility,
  type MediaKind,
  asc,
  count,
  db,
  desc,
  eq,
  inArray,
  matching,
  tables,
} from "@zoonk/db";

async function cachedListMedia(
  limit: number,
  offset: number,
  kind?: MediaKind,
  visibility?: LibraryVisibility,
) {
  "use cache: private";
  await requireAdminRouteAccess();

  const where = {
    ...(kind && { kind }),
    ...(visibility && { visibility }),
  } satisfies Filter<"mediaAssets">;

  const [assets, total] = await Promise.all([
    db.query.mediaAssets.findMany({
      columns: { prompt: false, scene: false },
      limit,
      offset,
      orderBy: (row) => [desc(row.createdAt), desc(row.id)],
      where,
    }),
    db.$count(tables.mediaAssets, matchingAny(matching.mediaAssets, where)),
  ]);

  const assetIds = assets.map((asset) => asset.id);

  // For the page's assets only: a relation `totals` would count every asset's screens.
  const [counts, firstUses] = await Promise.all([
    db
      .select({ mediaAssetId: tables.steps.mediaAssetId, total: count() })
      .from(tables.steps)
      .where(inArray(tables.steps.mediaAssetId, assetIds))
      .groupBy(tables.steps.mediaAssetId),
    db
      .selectDistinctOn([tables.steps.mediaAssetId], {
        mediaAssetId: tables.steps.mediaAssetId,
        title: tables.lessons.title,
      })
      .from(tables.steps)
      .innerJoin(tables.lessons, eq(tables.lessons.id, tables.steps.lessonId))
      .where(inArray(tables.steps.mediaAssetId, assetIds))
      .orderBy(
        asc(tables.steps.mediaAssetId),
        asc(tables.steps.lessonId),
        asc(tables.steps.position),
      ),
  ]);

  const screensByAsset = new Map(counts.map((row) => [row.mediaAssetId, row.total]));
  const lessonByAsset = new Map(firstUses.map((row) => [row.mediaAssetId, row.title]));

  return {
    assets: assets.map((asset) => ({
      ...asset,
      totals: { steps: screensByAsset.get(asset.id) ?? 0 },
      usedIn: lessonByAsset.get(asset.id) ?? null,
    })),
    total,
  };
}

export type ListedMediaAsset = Awaited<ReturnType<typeof listMedia>>["assets"][number];

export async function listMedia({
  kind,
  limit,
  offset,
  visibility,
}: {
  kind?: MediaKind;
  limit: number;
  offset: number;
  visibility?: LibraryVisibility;
}) {
  return cachedListMedia(limit, offset, kind, visibility);
}
