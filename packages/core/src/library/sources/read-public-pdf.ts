import "server-only";
import { type Source, prisma } from "@zoonk/db";
import { type PageReading, withPageReadings } from "./_utils/page-readings";
import { type FetchedDocument } from "./fetch-document";
import { type ParsedDocument, getMaxTextLength, hashPreviousReading } from "./parse-document";
import { readPublicFileCopy } from "./public-file-copy";
import {
  PDF_CONTENT_TYPE,
  SOURCE_READ_VERSION,
  type SourceTopic,
  hasOwnFreshnessChecks,
} from "./source-contract";

export type ReadScan = (input: {
  bytes: Uint8Array;
  contentHash: string;
  indices: number[];
}) => Promise<PageReading[]>;

export async function readPublicText({
  bytes,
  contentHash,
  parsed,
  readScan,
  topic,
}: {
  bytes: Uint8Array;
  contentHash: string;
  parsed: ParsedDocument;
  readScan?: ReadScan;
  topic?: SourceTopic;
}) {
  const extractedText = parsed.text?.trim() ? parsed.text : null;

  if (!parsed.visualPages || topic === "dataArtifact") {
    return { extractedText, readState: null };
  }

  const stored = await prisma.source.findFirst({
    select: { extractedText: true, readState: true },
    where: {
      contentHash,
      mimeType: PDF_CONTENT_TYPE,
      readState: readScan ? "read" : { in: ["read", "failed"] },
      visibility: "public",
    },
  });

  if (stored) {
    return stored;
  }

  if (!readScan) {
    return { extractedText, readState: null };
  }

  const pages = await readScan({ bytes, contentHash, indices: parsed.visualPages });
  const text = withPageReadings({ pages, text: parsed.text }).slice(0, getMaxTextLength(topic));

  const readState =
    pages.length === parsed.visualPages.length ? ("read" as const) : ("failed" as const);

  return { extractedText: text.trim() ? text : null, readState };
}

export async function hashStoredReading({
  fetched,
  stored,
  topic,
}: {
  fetched: { document: FetchedDocument; parsed: ParsedDocument; contentType: string };
  stored: Pick<Source, "id" | "contentHash" | "readVersion">;
  topic: SourceTopic;
}) {
  if (
    stored.readVersion >= SOURCE_READ_VERSION ||
    !hasOwnFreshnessChecks(topic) ||
    topic === "dataArtifact"
  ) {
    return null;
  }

  // The old text hash can't distinguish two editions with the same typed pages.
  if (
    fetched.contentType === PDF_CONTENT_TYPE &&
    (fetched.parsed.visualPages || !fetched.parsed.text?.trim())
  ) {
    const copy = await readPublicFileCopy(stored);

    if (copy) {
      return Buffer.from(copy.bytes).equals(fetched.document.bytes) ? stored.contentHash : null;
    }
  }

  return hashPreviousReading({ document: fetched.document, topic, version: stored.readVersion });
}
