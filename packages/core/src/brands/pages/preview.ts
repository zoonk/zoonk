import "server-only";
import { prisma } from "@zoonk/db";

export async function checkBrandPreview({
  slug,
  previewKey,
}: {
  slug: string;
  previewKey: string;
}) {
  return Boolean(
    await prisma.brandSite.findUnique({
      select: { id: true },
      where: { claimedAt: null, organization: { slug }, previewKey, removedAt: null },
    }),
  );
}
