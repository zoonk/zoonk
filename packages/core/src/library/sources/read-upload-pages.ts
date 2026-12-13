import "server-only";
import { transcribeMaterial } from "@zoonk/ai/tasks/material/transcribe-material";
import { prisma } from "@zoonk/db";
import { limitFunction } from "p-limit";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { getOnboardingDraftsCacheTag } from "../../cache/tags";
import { renderPdfPage } from "./render-pdf-page";
import { renderPhotoPage } from "./render-photo-page";
import { PAGE_BREAK, sourceStructureSchema } from "./source-contract";
import { PDF_CONTENT_TYPE } from "./source-limits";
import { readUploadedBlob } from "./upload-blob";

export async function findOwedUpload(sourceId: string) {
  const source = await prisma.source.findFirst({
    select: { blobUrl: true, mimeType: true, ownerId: true, structure: true, updatedAt: true },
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
    ownerId: source.ownerId,
    updatedAt: source.updatedAt,
  };
}

export type UploadReading = NonNullable<Awaited<ReturnType<typeof findOwedUpload>>>;

type PageInput = { index: number; upload: UploadReading };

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

export async function readUploadPage(input: PageInput): Promise<string | null> {
  const { ownerId } = input.upload;

  if (!ownerId) {
    throw new Error("The uploaded material could not be opened");
  }

  const image = await renderPage(input);

  if (!image) {
    return null;
  }

  const { data } = await transcribeMaterial({
    analytics: { contentScope: "personal", distinctId: ownerId },
    image,
  });

  return data.text.replaceAll("\u0000", "").replaceAll(PAGE_BREAK, "\n");
}

export type UploadPage = { index: number; text: string };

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
  const where = { id: sourceId, readState: "owed" as const, updatedAt };

  const source = await prisma.source.findFirst({
    select: { extractedText: true, ownerId: true },
    where,
  });

  if (!source?.ownerId) {
    return false;
  }

  const byIndex = new Map(pages.map(({ index, text }) => [index, text]));
  const text = (source.extractedText ?? "").split(PAGE_BREAK);

  const { count } = await prisma.source.updateMany({
    data: {
      extractedText: text.map((page, index) => byIndex.get(index) ?? page).join(PAGE_BREAK),
      readState: failed ? "failed" : "read",
    },
    where,
  });

  if (count === 0) {
    return false;
  }

  revalidateCacheTags([getOnboardingDraftsCacheTag(source.ownerId)]);
  return true;
}
