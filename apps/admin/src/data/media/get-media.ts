import "server-only";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { prisma } from "@zoonk/db";

export const MAX_MEDIA_USAGE_ROWS = 50;

export type AdminMediaAsset = NonNullable<Awaited<ReturnType<typeof getMedia>>>;

export async function getMedia(mediaAssetId: string) {
  "use cache: private";
  await requireAdminRouteAccess();

  return prisma.mediaAsset.findUnique({
    include: {
      _count: { select: { steps: true } },
      owner: { select: { email: true, id: true, name: true } },
      steps: {
        orderBy: [{ lessonId: "asc" }, { position: "asc" }],
        select: {
          id: true,
          kind: true,
          lesson: { select: { id: true, title: true } },
          position: true,
        },
        take: MAX_MEDIA_USAGE_ROWS,
      },
    },
    where: { id: mediaAssetId },
  });
}
