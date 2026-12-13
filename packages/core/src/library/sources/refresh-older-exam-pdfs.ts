import "server-only";
import { type Source, prisma } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { logWarning } from "@zoonk/utils/logger";
import { type FetchedDocument, fetchDocument } from "./fetch-document";
import { hashPreviousReading } from "./parse-document";
import { keepPublicFileCopy, readPublicFileCopy } from "./public-file-copy";
import { SOURCE_READ_VERSION, sourceStructureSchema } from "./source-contract";
import { PDF_CONTENT_TYPE } from "./source-limits";
import { parseFetchedWebDocument, toDownload } from "./web-sources";

/** An archive's PDFs are read by the same reader, so FIPI's zip of a subject's papers ages with it. */
const ZIP_CONTENT_TYPE = "application/zip";

type OlderSource = Pick<Source, "contentHash" | "id" | "readVersion" | "structure"> & {
  url: string;
};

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

async function rereadOlderFile(source: OlderSource) {
  const copy = await readPublicFileCopy(source);

  const document =
    copy?.contentType === PDF_CONTENT_TYPE
      ? { ...copy, charset: null, url: source.url }
      : await downloadSameEdition(source);

  if (!document) {
    return;
  }

  const reading = await parseFetchedWebDocument(document, readTopic(source));
  const { contentHash, parsed } = reading;

  if (!copy || contentHash !== source.contentHash) {
    await keepPublicFileCopy({ download: toDownload(reading), sourceId: source.id });
  }

  await prisma.source.updateMany({
    data: { contentHash, extractedText: parsed.text, readVersion: SOURCE_READ_VERSION },
    where: { contentHash: source.contentHash, id: source.id, readVersion: source.readVersion },
  });
}

export async function refreshOlderExamPdfs(sourceIds: string[]): Promise<void> {
  if (sourceIds.length === 0) {
    return;
  }

  const sources = await prisma.source.findMany({
    omit: { extractedText: true },
    where: {
      id: { in: sourceIds },
      mimeType: { in: [PDF_CONTENT_TYPE, ZIP_CONTENT_TYPE] },
      ownerId: null,
      readVersion: { lt: SOURCE_READ_VERSION },
      url: { not: null },
      visibility: "public",
    },
  });

  await Promise.all(
    sources.flatMap(({ url, ...source }) => (url ? [rereadOlderFile({ ...source, url })] : [])),
  );
}
