import "server-only";
import { type Source, prisma } from "@zoonk/db";
import { keepPublicFileCopy, readPublicFileCopy } from "./public-file-copy";
import { PDF_CONTENT_TYPE, SOURCE_READ_VERSION, sourceStructureSchema } from "./source-contract";
import { parseFetchedWebDocument, toDownload } from "./web-sources";

async function rereadKeptPdf(
  source: Pick<Source, "contentHash" | "id" | "readVersion" | "structure">,
) {
  const copy = await readPublicFileCopy(source);

  if (copy?.contentType !== PDF_CONTENT_TYPE) {
    return;
  }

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

export async function refreshOlderExamPdfs(sourceIds: string[]): Promise<void> {
  if (sourceIds.length === 0) {
    return;
  }

  const sources = await prisma.source.findMany({
    omit: { extractedText: true },
    where: {
      id: { in: sourceIds },
      mimeType: PDF_CONTENT_TYPE,
      ownerId: null,
      readVersion: { lt: SOURCE_READ_VERSION },
      url: { not: null },
      visibility: "public",
    },
  });

  await Promise.all(sources.map((source) => rereadKeptPdf(source)));
}
