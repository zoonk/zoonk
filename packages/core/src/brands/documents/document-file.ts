import "server-only";
import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { type BrandDocumentProblem } from "@zoonk/db/enums";
import { scopeCompanyKey } from "@zoonk/utils/identity-key";
import { withPageReadings } from "../../library/sources/_utils/page-readings";
import { readUploadedFile } from "../../library/sources/read-upload";
import { type UploadPage, type UploadReading } from "../../library/sources/read-upload-pages";
import { SOURCE_READ_VERSION, type SourceStructure } from "../../library/sources/source-contract";
import { hasWords } from "../../library/sources/source-read-status";
import { deleteUploadedBlob, keepUploadedBlob } from "../../library/sources/upload-blob";
import { type CompanyWork, holdCompanyWork } from "../billing/hold-company-work";
import { getMainLanguage } from "./_utils/main-language";
import { type DocumentToRead, NO_REPLACEMENT } from "./document-reading";
import { saveChangedPage } from "./save-document-pages";

export type DocumentFile = {
  contentHash: string;
  organizationId: string;
  /** Its place in our private storage. */
  pathname: string;
  /** What a scan's pages are read from. */
  scan: UploadReading;
  structure: SourceStructure;
  text: string | null;
  title: string;
};

/** Internal workflow bridge: a file as it arrived, with the pages only an eye can read still blank. */
export async function openDocumentFile({
  maxPages,
  organizationId,
  title,
  url,
}: Pick<DocumentToRead, "maxPages" | "organizationId" | "title" | "url">): Promise<
  | { file: DocumentFile; status: "opened" }
  | {
      problem: Extract<BrandDocumentProblem, "notFound" | "tooBig" | "unsupported">;
      status: "failed";
    }
> {
  const read = url ? await readUploadedFile(url) : ({ status: "notFound" } as const);

  if (!url || read.status !== "ready" || !read.content.blobUrl) {
    return { problem: read.status === "notFound" ? "notFound" : "unsupported", status: "failed" };
  }

  const { blobUrl, contentType, hash, parsed } = read.content;
  // A file nobody registered expires in a day, and this one was.
  await keepUploadedBlob(url);

  const scanned = parsed.visualPages ?? [];

  // Only these take a model to read, and a paying company pays for its own.
  if (scanned.length > maxPages) {
    return { problem: "tooBig", status: "failed" };
  }

  return {
    file: {
      contentHash: hash,
      organizationId,
      pathname: url,
      scan: {
        blobUrl,
        indices: scanned,
        mimeType: contentType,
        organizationId,
        ownerId: null,
        updatedAt: new Date(),
      },
      structure: { images: parsed.images.length, pages: parsed.pages, topic: "product" },
      text: parsed.text,
      title,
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

/** The document is this file now. A newer one sent meanwhile keeps waiting to replace it. */
async function takeFile({
  documentId,
  pathname,
  title,
}: { documentId: string } & Pick<DocumentFile, "pathname" | "title">): Promise<void> {
  const { url: previous } = foundRow(
    await db.query.brandDocuments.findFirst({ columns: { url: true }, where: { id: documentId } }),
  );

  if (previous === pathname) {
    return;
  }

  await db.transaction(async (tx) => {
    await tx
      .update(tables.brandDocuments)
      .set({ title, url: pathname })
      .where(eq(tables.brandDocuments.id, documentId))
      .returning()
      .then(foundRow);

    await tx
      .update(tables.brandDocuments)
      .set(NO_REPLACEMENT)
      .where(matching.brandDocuments({ id: documentId, replacementUrl: pathname }));
  });

  if (previous) {
    await deleteUploadedBlob(previous);
  }
}

/**
 * Internal workflow bridge, for a file read whole. A document keeps one row for its file, so a newer
 * file is a change to it and its lessons are checked like any page's. False when there are no words
 * to teach from.
 */
export async function saveDocumentFile({
  documentId,
  file: { contentHash, organizationId, pathname, scan, structure, text, title },
  readings,
}: {
  documentId: string;
  file: DocumentFile;
  readings: UploadPage[];
}): Promise<boolean> {
  // A document its team lost or took elsewhere meanwhile isn't this company's to write.
  const { audience } = foundRow(
    await db.query.brandDocuments.findFirst({ where: { id: documentId, organizationId } }),
  );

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

  const stored = await db.query.sources.findFirst({
    columns: { id: true },
    where: { identityKey, organizationId },
  });

  if (stored) {
    await saveChangedPage({ content, sourceId: stored.id });
    await takeFile({ documentId, pathname, title });
    return true;
  }

  const language = await getMainLanguage(organizationId);

  await db.transaction(async (tx) => {
    const source = foundRow(
      await tx
        .insert(tables.sources)
        .values({
          ...content,
          identityKey,
          kind: "upload",
          language,
          organizationId,
          visibility: teamOnly ? "private" : "public",
        })
        .returning({ id: tables.sources.id }),
    );

    await tx.insert(tables.brandDocumentSources).values({ documentId, sourceId: source.id });
  });

  await takeFile({ documentId, pathname, title });
  return true;
}

/** Internal workflow bridge: a file that couldn't be read is deleted unless its document is still it. */
export async function discardUnreadFile({
  documentId,
  pathname,
}: {
  documentId: string;
  pathname: string;
}): Promise<void> {
  const kept = await db.$count(
    tables.brandDocuments,
    matching.brandDocuments({
      OR: [{ replacementUrl: pathname }, { url: pathname }],
      id: documentId,
    }),
  );

  if (kept === 0) {
    await deleteUploadedBlob(pathname);
  }
}
