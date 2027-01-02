import "server-only";
import { db } from "@zoonk/db";
import { followSourceRedirects } from "./own-sources";

/** Internal: each document's content hash now, by id, which says whether what was read from it still stands. */
export async function readDocumentHashes(
  sourceIds: readonly string[],
): Promise<Record<string, string>> {
  const sources = await db.query.sources.findMany({
    columns: { contentHash: true, id: true },
    where: { id: { in: await followSourceRedirects(sourceIds) } },
  });

  return Object.fromEntries(sources.map(({ contentHash, id }) => [id, contentHash]));
}
