import "server-only";
import { type Filter, type MediaKind, and, countRows, prisma } from "@zoonk/db";
import { deleteStoredFile } from "../../files/delete-stored-file";

/** A picture or clip whose check failed this many times owes none, since another try would only pay again. */
export const CHECK_FAILURES = 3;

const OWED_CHECKS_PER_SWEEP = 100;

function owesCheck(kind: MediaKind): Filter<"MediaAsset"> {
  return (asset) =>
    and(asset.checkFailures.lt(CHECK_FAILURES), asset.checkOwedAt.isNotNull(), asset.kind.eq(kind));
}

/** Internal workflow bridge: null when the picture or clip owes no check. */
export function findOwedMediaCheck({
  assetId,
  kind,
}: {
  assetId: string;
  kind: MediaKind;
}): Promise<{ checkFailures: number } | null> {
  return prisma.orm.public.MediaAsset.where(owesCheck(kind))
    .where({ id: assetId })
    .select("checkFailures")
    .first();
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
  await prisma.orm.public.MediaAsset.where({ checkFailures, id: assetId }).updateAndCount({
    checkFailures: checkFailures + 1,
  });
}

/** Internal bridge for the daily sweep, for checks whose start failed. */
export async function listOwedMediaChecks(kind: MediaKind): Promise<string[]> {
  const assets = await prisma.orm.public.MediaAsset.where(owesCheck(kind))
    .orderBy((row) => row.checkOwedAt.asc())
    .limit(OWED_CHECKS_PER_SWEEP)
    .select("id")
    .all();

  return assets.map((asset) => asset.id);
}

/**
 * Internal workflow bridge: deletes a redraw or new voicing that no picture or clip shows, after it
 * failed its check, lost its asset or its check ran out of retries.
 */
export async function discardUnshownFile({ url }: { url: string }): Promise<void> {
  const shown = await countRows(prisma.orm.public.MediaAsset.where({ url }));

  if (shown === 0) {
    await deleteStoredFile({ url });
  }
}
