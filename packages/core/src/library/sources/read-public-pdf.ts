import "server-only";
import { type Source, type TransactionClient, executeSql, prisma, sql } from "@zoonk/db";
import { type PageReading, withPageReadings } from "./_utils/page-readings";
import { type FetchedDocument } from "./fetch-document";
import { type ParsedDocument, getMaxTextLength, hashPreviousReading } from "./parse-document";
import { readPublicFileCopy } from "./public-file-copy";
import { SOURCE_READ_VERSION, type SourceTopic, hasOwnFreshnessChecks } from "./source-contract";
import { PDF_CONTENT_TYPE } from "./source-limits";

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

  const stored = await prisma.orm.public.Source.where({
    contentHash,
    mimeType: PDF_CONTENT_TYPE,
    organizationId: null,
    visibility: "public",
  })
    .where((source) => source.readState.in(readScan ? ["read"] : ["read", "failed"]))
    .select("extractedText", "readState")
    .first();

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

export async function matchStoredReading({
  fetched,
  stored,
  topic,
}: {
  fetched: { document: FetchedDocument; parsed: ParsedDocument; contentType: string };
  stored: Pick<Source, "id" | "contentHash" | "readVersion">;
  topic: SourceTopic;
}) {
  if (stored.readVersion >= SOURCE_READ_VERSION || topic === "dataArtifact") {
    return null;
  }

  // The old text hash can't distinguish two editions with the same typed pages.
  const scan =
    fetched.contentType === PDF_CONTENT_TYPE &&
    (fetched.parsed.visualPages || !fetched.parsed.text?.trim());

  if (scan) {
    const copy = await readPublicFileCopy(stored);

    if (copy) {
      return Buffer.from(copy.bytes).equals(fetched.document.bytes)
        ? { hash: stored.contentHash, sameFile: true }
        : null;
    }
  }

  if (!hasOwnFreshnessChecks(topic)) {
    return null;
  }

  const previous = await hashPreviousReading({
    document: fetched.document,
    topic,
    version: stored.readVersion,
  });

  // Matching text rules out a change to the known lines, but cannot vouch for a scanned annex.
  return previous === stored.contentHash ? { hash: previous, sameFile: false } : null;
}

/** A different fingerprint for the same scan must not start a paid reading of a saved exam. */
export async function keepExamReading({
  contentHash,
  previousHash,
  sourceId,
  tx,
}: {
  contentHash: string;
  previousHash: string;
  sourceId: string;
  tx: TransactionClient;
}) {
  await executeSql(
    sql`
    UPDATE exam_blueprints
    SET edition = jsonb_set(edition, '{sourceHash}', to_jsonb(${contentHash}::text))
    WHERE source_id = ${sourceId}::uuid AND edition->>'sourceHash' = ${previousHash}
  `,
    tx,
  );

  await executeSql(
    sql`
    UPDATE exam_blueprints
    SET edition = jsonb_set(edition, '{setAside,sourceHash}', to_jsonb(${contentHash}::text))
    WHERE source_id = ${sourceId}::uuid AND edition #>> '{setAside,sourceHash}' = ${previousHash}
  `,
    tx,
  );

  await executeSql(
    sql`
    UPDATE exam_blueprints
    SET edition = jsonb_set(edition, ARRAY['annexHashes', ${sourceId}::text], to_jsonb(${contentHash}::text))
    WHERE edition #>> ARRAY['annexHashes', ${sourceId}::text] = ${previousHash}
  `,
    tx,
  );
}
