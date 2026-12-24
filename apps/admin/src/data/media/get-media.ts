import "server-only";
import { cacheAdminData } from "@/data/_utils/admin-data-cache";
import { prisma, related } from "@zoonk/db";

export const MAX_MEDIA_USAGE_ROWS = 50;

const cachedGetMedia = cacheAdminData(async (mediaAssetId: string) => {
  const asset = await prisma.orm.public.MediaAsset.where({ id: mediaAssetId })
    .include("owner", (owner) => owner.select("email", "id", "name"))
    .include("steps", (steps) =>
      steps.combine({
        shown: steps
          .orderBy([(step) => step.lessonId.asc(), (step) => step.position.asc()])
          .limit(MAX_MEDIA_USAGE_ROWS)
          .select("id", "kind", "position")
          .include("lesson", (lesson) => lesson.select("id", "title")),
        total: steps.count(),
      }),
    )
    .first();

  return asset
    ? {
        ...asset,
        stepCount: asset.steps.total,
        steps: asset.steps.shown.map((step) => ({ ...step, lesson: related(step.lesson) })),
      }
    : null;
});

export type AdminMediaAsset = NonNullable<Awaited<ReturnType<typeof getMedia>>>;

export async function getMedia(mediaAssetId: string) {
  return cachedGetMedia(mediaAssetId);
}
