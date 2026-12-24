import "server-only";
import { type Source, and, prisma } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { logWarning } from "@zoonk/utils/logger";
import { documentStructure } from "./_utils/page-readings";
import { type FetchedDocument, fetchDocument } from "./fetch-document";
import { hashPreviousReading } from "./parse-document";
import { keepPublicFileCopy, readPublicFileCopy } from "./public-file-copy";
import { type ReadScan, keepExamReading, readPublicText } from "./read-public-pdf";
import { SOURCE_COLUMNS } from "./source-columns";
import { SOURCE_READ_VERSION, sourceStructureSchema } from "./source-contract";
import { PDF_CONTENT_TYPE } from "./source-limits";
import { parseFetchedWebDocument, toDownload } from "./web-sources";

/** An archive's PDFs are read by the same reader, so FIPI's zip of a subject's papers ages with it. */
const ZIP_CONTENT_TYPE = "application/zip";

type OlderSource = Pick<
  Source,
  "contentHash" | "hasReadableText" | "id" | "readVersion" | "structure"
> & { url: string };

function readTopic(source: OlderSource) {
  return sourceStructureSchema.safeParse(source.structure).data?.topic ?? "regulation";
}

/**
 * Files stored before their bytes were kept have no copy, so they're downloaded again. A download is
 * used only when the reader its text was saved with reads it to the same text: a new edition is the
 * freshness check's to notice, and a publisher's error page is never saved as the document.
 */
async function downloadSameEdition(source: OlderSource): Promise<FetchedDocument | null> {
  const { data: download, error } = await safeAsync(() => fetchDocument(source.url));

  if (!download) {
    logWarning("An older exam file couldn't be downloaded again, so its saved text is read", error);
    return null;
  }

  const previous = await safeAsync(() =>
    hashPreviousReading({
      document: download,
      topic: readTopic(source),
      version: source.readVersion,
    }),
  );

  if (previous.data === source.contentHash) {
    return download;
  }

  logWarning(
    "An older exam file's download isn't the edition saved, so its saved text is read",
    previous.error,
  );

  return null;
}

async function rereadOlderFile(source: OlderSource, readScan?: ReadScan) {
  const copy = await readPublicFileCopy(source);

  const document =
    copy?.contentType === PDF_CONTENT_TYPE
      ? { ...copy, charset: null, url: source.url }
      : await downloadSameEdition(source);

  if (!document) {
    return;
  }

  const topic = readTopic(source);
  const reading = await parseFetchedWebDocument(document, topic);
  const { contentHash, parsed } = reading;

  // With no typed words, the old text hash matched only the page breaks, not this edition's scans:
  // a saved reading stays, while a file never read has nothing to keep and is read as served.
  if (
    !copy &&
    source.hasReadableText &&
    parsed.visualPages &&
    !parsed.text?.trim() &&
    contentHash !== source.contentHash
  ) {
    return;
  }

  if (!copy || contentHash !== source.contentHash) {
    await keepPublicFileCopy({ download: toDownload(reading), sourceId: source.id });
  }

  const edition = sourceStructureSchema.safeParse(source.structure).data?.edition;

  const text = await readPublicText({
    bytes: document.bytes,
    contentHash,
    parsed,
    readScan,
    topic,
  });

  await prisma.transaction(async (tx) => {
    const count = await tx.orm.public.Source.where({
      contentHash: source.contentHash,
      id: source.id,
      readVersion: source.readVersion,
    }).updateAndCount({
      contentHash,
      ...text,
      readVersion: SOURCE_READ_VERSION,
      structure: { ...documentStructure(parsed), topic, ...(edition && { edition }) },
    });

    // Matching typed text can't vouch for a downloaded annex, so only the kept file keeps the reading.
    if (count && copy && parsed.visualPages && contentHash !== source.contentHash) {
      await keepExamReading({
        contentHash,
        previousHash: source.contentHash,
        sourceId: source.id,
        tx,
      });
    }
  });
}

export async function refreshOlderExamPdfs(
  sourceIds: string[],
  readScan?: ReadScan,
): Promise<void> {
  if (sourceIds.length === 0) {
    return;
  }

  const sources = await prisma.orm.public.Source.where((source) =>
    and(
      source.id.in(sourceIds),
      source.mimeType.in([PDF_CONTENT_TYPE, ZIP_CONTENT_TYPE]),
      source.ownerId.isNull(),
      source.readVersion.lt(SOURCE_READ_VERSION),
      source.url.isNotNull(),
      source.visibility.eq("public"),
    ),
  )
    .select(...SOURCE_COLUMNS)
    .all();

  await Promise.all(
    sources.flatMap(({ url, ...source }) =>
      url ? [rereadOlderFile({ ...source, url }, readScan)] : [],
    ),
  );
}
