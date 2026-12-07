import "server-only";
import { type MediaKind, prisma } from "@zoonk/db";
import { deleteStoredFile } from "../../files/delete-stored-file";

/** A picture or clip whose check failed this many times owes none, since another try would only pay again. */
export const CHECK_FAILURES = 3;

const OWED_CHECKS_PER_SWEEP = 100;

function owesCheck(kind: MediaKind) {
  return { checkFailures: { lt: CHECK_FAILURES }, checkOwedAt: { not: null }, kind };
}

/** Internal workflow bridge: null when the picture or clip owes no check. */
export function findOwedMediaCheck({
  assetId,
  kind,
}: {
  assetId: string;
  kind: MediaKind;
}): Promise<{ checkFailures: number } | null> {
  return prisma.mediaAsset.findFirst({
    select: { checkFailures: true },
    where: { ...owesCheck(kind), id: assetId },
  });
}

/**
 * Internal workflow bridge: a check that failed after its retries. It moves the count on from the
 * one its check read, so a retry of this write counts the failure once.
 */
export async function recordFailedMediaCheck({
  assetId,
  checkFailures,
}: {
  assetId: string;
  checkFailures: number;
}): Promise<void> {
  await prisma.mediaAsset.updateMany({
    data: { checkFailures: checkFailures + 1 },
    where: { checkFailures, id: assetId },
  });
}

/** Internal bridge for the daily sweep, for checks whose start failed. */
export async function listOwedMediaChecks(kind: MediaKind): Promise<string[]> {
  const assets = await prisma.mediaAsset.findMany({
    orderBy: { checkOwedAt: "asc" },
    select: { id: true },
    take: OWED_CHECKS_PER_SWEEP,
    where: owesCheck(kind),
  });

  return assets.map((asset) => asset.id);
}

/**
 * Internal workflow bridge: deletes a redraw or new voicing that no picture or clip shows, after it
 * failed its check, lost its asset or its check ran out of retries.
 */
export async function discardUnshownFile({ url }: { url: string }): Promise<void> {
  const shown = await prisma.mediaAsset.count({ where: { url } });

  if (shown === 0) {
    await deleteStoredFile({ url });
  }
}
