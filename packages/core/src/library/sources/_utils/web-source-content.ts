import "server-only";
import { type ReadScan, readPublicText } from "../read-public-pdf";
import { SOURCE_READ_VERSION, type SourceStructure, type SourceTopic } from "../source-contract";
import { type fetchAndParse } from "../web-sources";
import { documentStructure } from "./page-readings";

/** What a fetched page saves over its stored copy. */
export async function toSourceContent({
  edition,
  fetched,
  now,
  readScan,
  topic,
  validUntil,
}: {
  edition?: string | null;
  fetched: Awaited<ReturnType<typeof fetchAndParse>>;
  now: Date;
  readScan?: ReadScan;
  topic: SourceTopic;
  validUntil: Date | undefined;
}) {
  return {
    contentHash: fetched.contentHash,
    ...(await readPublicText({
      bytes: fetched.document.bytes,
      contentHash: fetched.contentHash,
      parsed: fetched.parsed,
      readScan,
      topic,
    })),
    fetchedAt: now,
    mimeType: fetched.contentType,
    readVersion: SOURCE_READ_VERSION,
    structure: {
      ...documentStructure(fetched.parsed),
      ...(edition && { edition }),
      topic,
    } satisfies SourceStructure,
    validUntil,
  };
}
