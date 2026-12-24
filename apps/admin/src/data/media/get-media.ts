import "server-only";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { prisma, related } from "@zoonk/db";

export const MAX_MEDIA_USAGE_ROWS = 50;

export type AdminMediaAsset = NonNullable<Awaited<ReturnType<typeof getMedia>>>;

export async function getMedia(mediaAssetId: string) {
  "use cache: private";
  await requireAdminRouteAccess();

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
}
