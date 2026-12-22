import "server-only";
import { prisma } from "@zoonk/db";
import { type BrandDocumentProblem } from "@zoonk/db/enums";
import { scopeCompanyKey } from "@zoonk/utils/identity-key";
import { withPageReadings } from "../../library/sources/_utils/page-readings";
import { readUploadedFile } from "../../library/sources/read-upload";
import { type UploadPage, type UploadReading } from "../../library/sources/read-upload-pages";
import { SOURCE_READ_VERSION, type SourceStructure } from "../../library/sources/source-contract";
import { hasWords } from "../../library/sources/source-read-status";
import { deleteUploadedBlob, keepUploadedBlob } from "../../library/sources/upload-blob";
import { getMainLanguage } from "./_utils/main-language";
import { saveChangedPage } from "./save-document-pages";

export type DocumentFile = {
  contentHash: string;
  /** What a scan's pages are read from. */
  scan: UploadReading;
  structure: SourceStructure;
  text: string | null;
};

/** Internal workflow bridge: a file as it arrived, with the pages only an eye can read still blank. */
export async function openDocumentFile({
  documentId,
  pathname,
}: {
  documentId: string;
  pathname: string;
}): Promise<
  | { file: DocumentFile; status: "opened" }
  | { problem: Extract<BrandDocumentProblem, "notFound" | "unsupported">; status: "failed" }
> {
  const { organizationId } = await prisma.brandDocument.findUniqueOrThrow({
    select: { organizationId: true },
    where: { id: documentId },
  });

  const read = await readUploadedFile(pathname);

  if (read.status !== "ready" || !read.content.blobUrl) {
    return { problem: read.status === "notFound" ? "notFound" : "unsupported", status: "failed" };
  }

  const { blobUrl, contentType, hash, parsed } = read.content;

  return {
    file: {
      contentHash: hash,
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

/**
 * Internal workflow bridge. A document keeps one row for its file, so a newer file is a change to it
 * and its lessons are checked like any page's. False when there are no words to teach from.
 */
export async function saveDocumentFile({
  documentId,
  file: { contentHash, scan, structure, text },
  readings,
}: {
  documentId: string;
  file: DocumentFile;
  readings: UploadPage[];
}): Promise<boolean> {
  const { audience, organizationId, title } = await prisma.brandDocument.findUniqueOrThrow({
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

  await keepUploadedBlob(scan.blobUrl);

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
