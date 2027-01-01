import "server-only";
import { db, foundRow } from "@zoonk/db";
import { optimizeImage } from "../../../images/optimize-image";
import { readUploadedBlob } from "../../../library/sources/upload-blob";
import { FRAME_EDGES } from "../contract";

/** As large as reading a button on it takes: each picture is paid for by its size. */
async function toLookedAt(image: Uint8Array): Promise<{ data: Uint8Array; mediaType: string }> {
  const { data, error } = await optimizeImage({ format: "webp", image, maxEdge: FRAME_EDGES.long });

  if (error) {
    throw error;
  }

  return { data, mediaType: "image/webp" };
}

/**
 * A company's pictures for a model to look at, in the order they're asked for. Where it says
 * something sits is a share of the whole picture, so it holds on the one people see.
 */
export async function openAttachments({
  organizationId,
  pictureIds,
}: {
  organizationId: string;
  pictureIds: readonly string[];
}): Promise<{ data: Uint8Array; mediaType: string }[]> {
  const rows = await db.query.brandAttachments.findMany({
    columns: { id: true, url: true },
    where: { id: { in: [...pictureIds] }, organizationId },
  });

  const urls = new Map(rows.map(({ id, url }) => [id, url]));

  return Promise.all(
    pictureIds.map(async (id) => {
      const { bytes } = foundRow(await readUploadedBlob(urls.get(id) ?? ""));
      return toLookedAt(bytes);
    }),
  );
}
