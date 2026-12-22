import { type TransactionClient } from "@zoonk/db";
import { type LibraryProvenance, toProvenanceData } from "../_utils/library-rows";
import { INSTRUMENT_IDENTITY_PREFIX } from "./contract";
import { type InstrumentPicture } from "./instrument-pictures";

function reuseKeyOf({ url }: InstrumentPicture): string {
  return `${INSTRUMENT_IDENTITY_PREFIX}${url}`;
}

/** One row per drawing, shared by every course that shows it. Returns their ids by url. */
export async function savePictures(
  tx: TransactionClient,
  {
    pictures,
    provenance,
  }: { pictures: readonly InstrumentPicture[]; provenance: LibraryProvenance },
): Promise<ReadonlyMap<string, string>> {
  if (pictures.length === 0) {
    return new Map();
  }

  await tx.mediaAsset.createMany({
    data: pictures.map((picture) => ({
      ...picture,
      ...toProvenanceData(provenance),
      kind: "image" as const,
      mimeType: "image/webp",
      reuseKey: reuseKeyOf(picture),
    })),
    skipDuplicates: true,
  });

  const rows = await tx.mediaAsset.findMany({
    select: { id: true, url: true },
    where: { reuseKey: { in: pictures.map((picture) => reuseKeyOf(picture)) } },
  });

  return new Map(rows.map((row) => [row.url, row.id]));
}
