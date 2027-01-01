import "server-only";
import { db, foundRow } from "@zoonk/db";
import { readUploadedBlob } from "../../../library/sources/upload-blob";

/** A company's pictures for a model to look at, in the order they're asked for. */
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
      const { bytes: data, contentType: mediaType } = foundRow(
        await readUploadedBlob(urls.get(id) ?? ""),
      );

      return { data, mediaType };
    }),
  );
}
