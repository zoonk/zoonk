import "server-only";
import { cacheAdminData } from "@/data/_utils/admin-data-cache";
import { type LibraryVisibility, type MediaKind, countRows, prisma, related } from "@zoonk/db";

const cachedListMedia = cacheAdminData(
  async (limit: number, offset: number, kind?: MediaKind, visibility?: LibraryVisibility) => {
    const matching = prisma.orm.public.MediaAsset.with(
      (assets) => kind !== undefined && assets.where({ kind }),
    ).with((assets) => visibility !== undefined && assets.where({ visibility }));

    const [assets, total] = await Promise.all([
      matching
        .orderBy([(asset) => asset.createdAt.desc(), (asset) => asset.id.desc()])
        .offset(offset)
        .limit(limit)
        .select("height", "id", "kind", "language", "url", "width")
        .all(),
      countRows(matching),
    ]);

    const assetIds = assets.map((asset) => asset.id);

    const [counts, firstUses] = await Promise.all([
      prisma.orm.public.Step.where((step) => step.mediaAssetId.in(assetIds))
        .groupBy("mediaAssetId")
        .aggregate((aggregate) => ({ count: aggregate.count() })),
      prisma.orm.public.Step.where((step) => step.mediaAssetId.in(assetIds))
        .orderBy([
          (step) => step.mediaAssetId.asc(),
          (step) => step.lessonId.asc(),
          (step) => step.position.asc(),
        ])
        .distinctOn("mediaAssetId")
        .select("mediaAssetId")
        .include("lesson", (lesson) => lesson.select("title"))
        .all(),
    ]);

    const screensByAsset = new Map(counts.map((row) => [row.mediaAssetId, row.count]));

    const lessonByAsset = new Map(
      firstUses.map((row) => [row.mediaAssetId, related(row.lesson).title]),
    );

    return {
      assets: assets.map((asset) => ({
        ...asset,
        _count: { steps: screensByAsset.get(asset.id) ?? 0 },
        usedIn: lessonByAsset.get(asset.id) ?? null,
      })),
      total,
    };
  },
);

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
