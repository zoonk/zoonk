import "server-only";
import { type TransactionClient, db } from "@zoonk/db";
import { OWN_FILES_WEB_PATH, toOwnFileUrl } from "@zoonk/utils/user-blobs";
import { type DraftPicture } from "../draft-contract";

const toWebUrl = (url: string) => toOwnFileUrl({ baseUrl: OWN_FILES_WEB_PATH, url });

const toClip = ({ clipUrl, durationMs }: { clipUrl: string | null; durationMs: number | null }) =>
  clipUrl && durationMs !== null ? { durationMs, url: toWebUrl(clipUrl) } : null;

/** The company's own pictures with these ids: sent for a lesson, or on one that's live. */
export async function readDraftPictures(
  { ids, organizationId }: { ids: readonly string[]; organizationId: string },
  client: TransactionClient = db,
): Promise<DraftPicture[]> {
  if (ids.length === 0) {
    return [];
  }

  const where = { id: { in: [...ids] }, organizationId };

  const [attachments, assets] = await Promise.all([
    client.query.brandAttachments.findMany({ where }),
    client.query.mediaAssets.findMany({ where: { ...where, kind: "image" } }),
  ]);

  return [...attachments, ...assets].flatMap(({ height, id, url, width, ...clip }) =>
    height && width ? [{ clip: toClip(clip), height, id, url: toWebUrl(url), width }] : [],
  );
}
