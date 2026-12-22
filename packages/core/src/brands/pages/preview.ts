import "server-only";
import { prisma } from "@zoonk/db";

/** On a private link Admin opens for staff, so their look isn't taken for the company's. */
export const STAFF_VIEW_PARAM = "staff";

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
