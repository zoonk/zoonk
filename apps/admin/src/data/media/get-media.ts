import "server-only";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { asc, db, eq, tables } from "@zoonk/db";

export const MAX_MEDIA_USAGE_ROWS = 50;

export type AdminMediaAsset = NonNullable<Awaited<ReturnType<typeof getMedia>>>;

export async function getMedia(mediaAssetId: string) {
  "use cache: private";
  await requireAdminRouteAccess();

  const [asset, screens] = await Promise.all([
    db.query.mediaAssets.findFirst({
      where: { id: mediaAssetId },
      with: {
        owner: { columns: { email: true, id: true, name: true } },
        steps: {
          columns: { id: true, kind: true, position: true },
          limit: MAX_MEDIA_USAGE_ROWS,
          orderBy: (row) => [asc(row.lessonId), asc(row.position)],
          with: { lesson: { columns: { id: true, title: true } } },
        },
      },
    }),
    db.$count(tables.steps, eq(tables.steps.mediaAssetId, mediaAssetId)),
  ]);

  return asset ? { ...asset, totals: { steps: screens } } : null;
}
