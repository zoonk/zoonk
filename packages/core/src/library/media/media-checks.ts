import "server-only";
import { type Filter, type MediaKind, db, eq, matching, tables } from "@zoonk/db";
import { deleteStoredFile } from "../../files/delete-stored-file";

/** A picture or clip whose check failed this many times owes none, since another try would only pay again. */
export const CHECK_FAILURES = 3;

const OWED_CHECKS_PER_SWEEP = 100;

function owesCheck(kind: MediaKind) {
  return {
    checkFailures: { lt: CHECK_FAILURES },
    checkOwedAt: { isNotNull: true },
    kind,
  } satisfies Filter<"mediaAssets">;
}

/** Internal workflow bridge: null when the picture or clip owes no check. */
export function findOwedMediaCheck({
  assetId,
  kind,
}: {
  assetId: string;
  kind: MediaKind;
}): Promise<{ checkFailures: number } | null> {
  return db.query.mediaAssets
    .findFirst({ columns: { checkFailures: true }, where: { ...owesCheck(kind), id: assetId } })
    .then((row) => row ?? null);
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
  await db
    .update(tables.mediaAssets)
    .set({ checkFailures: checkFailures + 1 })
    .where(matching.mediaAssets({ checkFailures, id: assetId }));
}

/** Internal bridge for the daily sweep, for checks whose start failed. */
export async function listOwedMediaChecks(kind: MediaKind): Promise<string[]> {
  const assets = await db.query.mediaAssets.findMany({
    columns: { id: true },
    limit: OWED_CHECKS_PER_SWEEP,
    orderBy: { checkOwedAt: "asc" },
    where: owesCheck(kind),
  });

  return assets.map((asset) => asset.id);
}

/**
 * Internal workflow bridge: deletes a redraw or new voicing that no picture or clip shows, after it
 * failed its check, lost its asset or its check ran out of retries.
 */
export async function discardUnshownFile({ url }: { url: string }): Promise<void> {
  const shown = await db.$count(tables.mediaAssets, eq(tables.mediaAssets.url, url));

  if (shown === 0) {
    await deleteStoredFile({ url });
  }
}
