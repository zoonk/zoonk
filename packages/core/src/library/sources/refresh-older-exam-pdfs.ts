import "server-only";
import { type Source, prisma } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { logWarning } from "@zoonk/utils/logger";
import { keepPublicFileCopy, readPublicFileCopy } from "./public-file-copy";
import { PDF_CONTENT_TYPE, SOURCE_READ_VERSION, sourceStructureSchema } from "./source-contract";
import { parseFetchedWebDocument, refreshWebSource, toDownload } from "./web-sources";

/** An archive's PDFs are read by the same reader, so FIPI's zip of a subject's papers ages with it. */
const ZIP_CONTENT_TYPE = "application/zip";

type OlderSource = Pick<Source, "contentHash" | "id" | "readVersion" | "structure">;

async function rereadKeptPdf({
  copy,
  source,
}: {
  copy: NonNullable<Awaited<ReturnType<typeof readPublicFileCopy>>>;
  source: OlderSource;
}) {
  const topic = sourceStructureSchema.safeParse(source.structure).data?.topic ?? "regulation";
  const reading = await parseFetchedWebDocument({ ...copy, charset: null }, topic);
  const { contentHash, parsed } = reading;

  if (contentHash !== source.contentHash) {
    await keepPublicFileCopy({ download: toDownload(reading), sourceId: source.id });
  }

  await prisma.source.updateMany({
    data: { contentHash, extractedText: parsed.text, readVersion: SOURCE_READ_VERSION },
    where: { contentHash: source.contentHash, id: source.id, readVersion: source.readVersion },
  });
}

/**
 * Files stored before their bytes were kept have no copy, so they're downloaded again. A publisher
 * that's down leaves the saved text to be read, as the reading must go on without it.
 */
async function rereadOlderFile(source: OlderSource) {
  const copy = await readPublicFileCopy(source);

  if (copy?.contentType === PDF_CONTENT_TYPE) {
    await rereadKeptPdf({ copy, source });
    return;
  }

  const { error } = await safeAsync(() => refreshWebSource(source.id));

  if (error) {
    logWarning("An older exam file couldn't be downloaded again, so its saved text is read", error);
  }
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

  await Promise.all(sources.map((source) => rereadOlderFile(source)));
}
