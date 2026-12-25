import "server-only";
import { transcribeMaterial } from "@zoonk/ai/tasks/material/transcribe-material";
import { type Filter, db, matching, tables } from "@zoonk/db";
import { limitFunction } from "p-limit";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { getOnboardingDraftsCacheTag } from "../../cache/tags";
import { type PageReading, withPageReadings } from "./_utils/page-readings";
import { type ReadScan } from "./read-public-pdf";
import { renderPdfPage } from "./render-pdf-page";
import { renderPhotoPage } from "./render-photo-page";
import { PAGE_BREAK, sourceStructureSchema } from "./source-contract";
import { PDF_CONTENT_TYPE } from "./source-limits";
import { readUploadedBlob, stagePdf } from "./upload-blob";

export async function findOwedUpload(sourceId: string) {
  const source = await db.query.sources.findFirst({
    columns: {
      blobUrl: true,
      mimeType: true,
      organizationId: true,
      ownerId: true,
      structure: true,
      updatedAt: true,
    },
    where: { id: sourceId, kind: "upload", readState: "owed", visibility: "private" },
  });

  if (!source) {
    return null;
  }

  const structure = sourceStructureSchema.safeParse(source.structure).data;

  return {
    blobUrl: source.blobUrl,
    indices: structure?.visualPages ?? [],
    mimeType: source.mimeType,
    organizationId: source.organizationId,
    ownerId: source.ownerId,
    updatedAt: source.updatedAt,
  };
}

export type UploadReading = NonNullable<Awaited<ReturnType<typeof findOwedUpload>>>;

export type PublicReading = { blobUrl: string; indices: number[]; mimeType: string; public: true };

export async function preparePublicReading({
  bytes,
  indices,
}: Parameters<ReadScan>[0]): Promise<PublicReading> {
  return { blobUrl: await stagePdf({ bytes }), indices, mimeType: PDF_CONTENT_TYPE, public: true };
}

type PageInput = { index: number; upload: UploadReading | PublicReading };

async function renderUploadPage({ index, upload }: PageInput) {
  const blob = upload.blobUrl ? await readUploadedBlob(upload.blobUrl) : null;

  if (!blob || blob.contentType !== upload.mimeType) {
    throw new Error("The uploaded material could not be opened");
  }

  return blob.contentType === PDF_CONTENT_TYPE
    ? renderPdfPage({ bytes: blob.bytes, index })
    : renderPhotoPage(blob);
}

// Workflows can share one process. Bound the whole file, decoded pixels and canvas together,
// then release the slot while transcription waits on the model.
const renderPage = limitFunction(renderUploadPage, { concurrency: 4 });

export { withPageReadings } from "./_utils/page-readings";

/** One page's words, kept on that page: a page break inside them would shift every later page. */
async function transcribePage(
  params: Pick<Parameters<typeof transcribeMaterial>[0], "analytics" | "image">,
): Promise<Omit<UploadPage, "index">> {
  const { data } = await transcribeMaterial(params);

  return {
    missingWriting: data.missingWriting,
    text: data.text.replaceAll("\u0000", "").replaceAll(PAGE_BREAK, "\n"),
  };
}

/** A public PDF's scanned page read as the app reads it; null when the page can't be drawn. */
export async function readPublicPdfPage({
  bytes,
  index,
}: {
  bytes: Uint8Array;
  index: number;
}): Promise<string | null> {
  const image = await renderPdfPage({ bytes, index });

  if (!image) {
    return null;
  }

  const { text } = await transcribePage({ analytics: { contentScope: "shared" }, image });
  return text;
}

/** `holdId` is the company's, for its own document. */
export async function readUploadPage({
  holdId,
  ...input
}: PageInput & { holdId?: string }): Promise<UploadPage | null> {
  const { upload } = input;

  if (!("public" in upload) && !upload.ownerId && !upload.organizationId) {
    throw new Error("The uploaded material could not be opened");
  }

  const image = await renderPage(input);

  if (!image) {
    return null;
  }

  const page = await transcribePage({
    analytics:
      "public" in upload
        ? { contentScope: "shared" }
        : { contentScope: "personal", distinctId: upload.ownerId ?? undefined, holdId },
    image,
  });

  return { ...page, index: input.index };
}

/** A learner's page still teaches what could be read of it; a company's document waits for the rest. */
export type UploadPage = PageReading & { missingWriting?: boolean };

/** False when nothing was saved: the source was read, removed or uploaded again meanwhile. */
export async function saveUploadReading({
  failed,
  pages,
  sourceId,
  updatedAt,
}: {
  failed: boolean;
  pages: UploadPage[];
  sourceId: string;
  updatedAt?: Date;
}): Promise<boolean> {
  const where = {
    id: sourceId,
    readState: "owed",
    ...(updatedAt && { updatedAt: { eq: updatedAt } }),
  } satisfies Filter<"sources">;

  const source = await db.query.sources.findFirst({
    columns: { extractedText: true, ownerId: true },
    where,
  });

  if (!source?.ownerId) {
    return false;
  }

  const { rowCount } = await db
    .update(tables.sources)
    .set({
      extractedText: withPageReadings({ pages, text: source.extractedText }),
      readState: failed ? "failed" : "read",
    })
    .where(matching.sources(where));

  if (!rowCount) {
    return false;
  }

  revalidateCacheTags([getOnboardingDraftsCacheTag(source.ownerId)]);
  return true;
}
