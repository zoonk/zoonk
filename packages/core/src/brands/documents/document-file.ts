import "server-only";
import { prisma } from "@zoonk/db";
import { type BrandDocumentProblem } from "@zoonk/db/enums";
import { scopeCompanyKey } from "@zoonk/utils/identity-key";
import { withPageReadings } from "../../library/sources/_utils/page-readings";
import { readUploadedFile } from "../../library/sources/read-upload";
import { type UploadPage, type UploadReading } from "../../library/sources/read-upload-pages";
import { SOURCE_READ_VERSION, type SourceStructure } from "../../library/sources/source-contract";
import { hasWords } from "../../library/sources/source-read-status";
import { deleteUploadedBlob } from "../../library/sources/upload-blob";
import { type CompanyWork, holdCompanyWork } from "../billing/hold-company-work";
import { getMainLanguage } from "./_utils/main-language";
import { saveChangedPage } from "./save-document-pages";

export type DocumentFile = {
  contentHash: string;
  organizationId: string;
  /** What a scan's pages are read from. */
  scan: UploadReading;
  structure: SourceStructure;
  text: string | null;
};

/** Internal workflow bridge: a file as it arrived, with the pages only an eye can read still blank. */
export async function openDocumentFile(
  documentId: string,
): Promise<
  | { file: DocumentFile; status: "opened" }
  | { problem: Extract<BrandDocumentProblem, "notFound" | "unsupported">; status: "failed" }
> {
  const { organizationId, url } = await prisma.brandDocument.findUniqueOrThrow({
    select: { organizationId: true, url: true },
    where: { id: documentId },
  });

  const read = url ? await readUploadedFile(url) : ({ status: "notFound" } as const);

  if (read.status !== "ready" || !read.content.blobUrl) {
    return { problem: read.status === "notFound" ? "notFound" : "unsupported", status: "failed" };
  }

  const { blobUrl, contentType, hash, parsed } = read.content;

  return {
    file: {
      contentHash: hash,
      organizationId,
      scan: {
        blobUrl,
        indices: parsed.visualPages ?? [],
        mimeType: contentType,
        organizationId,
        ownerId: null,
        updatedAt: new Date(),
      },
      structure: { images: parsed.images.length, pages: parsed.pages, topic: "product" },
      text: parsed.text,
    },
    status: "opened",
  };
}

/** What transcribing one scanned page costs us. */
const PAGE_MICROS = 600;

/** Internal workflow bridge: the company pays to have its scanned pages read. */
export function holdScan({
  contentHash,
  organizationId,
  scan,
}: Pick<DocumentFile, "contentHash" | "organizationId" | "scan">): Promise<CompanyWork> {
  return holdCompanyWork({
    costMicros: scan.indices.length * PAGE_MICROS,
    id: `scan:${organizationId}:${contentHash}`,
    organizationId,
  });
}

/**
 * Internal workflow bridge. A document keeps one row for its file, so a newer file is a change to it
 * and its lessons are checked like any page's. False when there are no words to teach from.
 */
export async function saveDocumentFile({
  documentId,
  file: { contentHash, organizationId, scan, structure, text },
  readings,
}: {
  documentId: string;
  file: DocumentFile;
  readings: UploadPage[];
}): Promise<boolean> {
  const { audience, title } = await prisma.brandDocument.findUniqueOrThrow({
    where: { id: documentId },
  });

  const extractedText = withPageReadings({ pages: readings, text });

  if (!hasWords(extractedText) || !scan.blobUrl) {
    return false;
  }

  const teamOnly = audience === "team";
  const key = `file:${documentId}`;
  const identityKey = scopeCompanyKey({ key, organizationId, teamOnly });

  const content = {
    blobUrl: scan.blobUrl,
    contentHash,
    extractedText,
    fetchedAt: new Date(),
    mimeType: scan.mimeType ?? "",
    readVersion: SOURCE_READ_VERSION,
    structure,
    title,
  };

  const stored = await prisma.source.findFirst({
    select: { blobUrl: true, contentHash: true, id: true },
    where: { identityKey, organizationId },
  });

  if (stored) {
    await saveChangedPage({ content, sourceId: stored.id });

    if (stored.blobUrl && stored.blobUrl !== scan.blobUrl) {
      await deleteUploadedBlob(stored.blobUrl);
    }

    return true;
  }

  await prisma.source.create({
    data: {
      ...content,
      brandDocuments: { create: { documentId } },
      identityKey,
      kind: "upload",
      language: await getMainLanguage(organizationId),
      organizationId,
      visibility: teamOnly ? "private" : "public",
    },
  });

  return true;
}
