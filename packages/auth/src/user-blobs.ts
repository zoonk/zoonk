import { del, list } from "@vercel/blob";
import { prisma } from "@zoonk/db";
import { lockLearner } from "@zoonk/db/learner-writes";
import { getEnvironment } from "@zoonk/utils/environment";
import { getPrivateBlobStore, isPrivateBlobStoreConfigured } from "@zoonk/utils/private-blob-store";
import {
  getPrivateAudioFolder,
  getPrivateImageFolder,
  getUserBlobFolders,
} from "@zoonk/utils/user-blobs";

/** The Blob API lists and deletes up to 1,000 files per call. */
const PAGE_SIZE = 1000;

/** A public upload, such as an exam notice, is shared with every learner, so it stays when its uploader goes. */
async function withoutSharedUploads(urls: string[]): Promise<string[]> {
  const shared = await prisma.source.findMany({
    select: { blobUrl: true },
    where: { blobUrl: { in: urls }, visibility: "public" },
  });

  const sharedUrls = new Set(shared.map((source) => source.blobUrl));

  return urls.filter((url) => !sharedUrls.has(url));
}

async function deleteFolderPage({
  cursor,
  prefix,
}: {
  cursor?: string;
  prefix: string;
}): Promise<void> {
  const store = getPrivateBlobStore();
  const page = await list({ cursor, limit: PAGE_SIZE, prefix, ...store });
  const urls = await withoutSharedUploads(page.blobs.map((blob) => blob.url));

  if (urls.length > 0) {
    await del(urls, store);
  }

  if (page.hasMore && page.cursor) {
    await deleteFolderPage({ cursor: page.cursor, prefix });
  }
}

/** Pictures of a course and recordings moved from a guest stay in the guest's folder. */
async function deleteMovedPictures(userId: string): Promise<void> {
  const [pictures, maps, recordings] = await Promise.all([
    prisma.mediaAsset.findMany({ select: { url: true }, where: { ownerId: userId } }),
    prisma.chapterMindMap.findMany({
      select: { imageUrl: true, thumbnailUrl: true },
      where: { chapter: { ownerId: userId, visibility: "private" } },
    }),
    prisma.spokenTake.findMany({
      select: { recordingPath: true, recordingUrl: true },
      where: { OR: [{ recordingPath: { not: null } }, { recordingUrl: { not: null } }], userId },
    }),
  ]);

  const ownFolders = [`/${getPrivateImageFolder(userId)}`, `/${getPrivateAudioFolder(userId)}`];

  const moved = [
    ...pictures.map((picture) => picture.url),
    ...maps.flatMap((map) => [map.imageUrl, map.thumbnailUrl]),
    ...recordings.map((take) => take.recordingUrl ?? take.recordingPath),
  ].filter(
    // A recording whose address wasn't saved has only its path, which has no leading slash.
    (url): url is string =>
      url !== null && !ownFolders.some((folder) => `/${url}`.includes(folder)),
  );

  if (moved.length > 0) {
    await del(moved, getPrivateBlobStore());
  }
}

/**
 * A recording can still be on its way after the folders were emptied. A take claims its place,
 * under the learner's lock, before its upload, so deleting the takes under that lock finds every
 * file already claimed by its path; an upload that lands afterwards finds no take and deletes its
 * own file.
 */
async function deleteTakesAndRecordings(userId: string): Promise<void> {
  const takes = await prisma.$transaction(async (tx) => {
    await lockLearner(tx, { userId });

    const recordings = await tx.spokenTake.findMany({
      select: { recordingPath: true, recordingUrl: true },
      where: { userId },
    });

    await tx.spokenTake.deleteMany({ where: { userId } });

    return recordings;
  });

  const files = takes
    .map((take) => take.recordingUrl ?? take.recordingPath)
    .filter((file): file is string => file !== null);

  if (files.length > 0) {
    await del(files, getPrivateBlobStore());
  }
}

/**
 * Call before the account goes: its rows cascade away with it and nothing else would find the files
 * again. Idempotent, so a retried account deletion finishes it.
 */
export async function deleteUserBlobs(userId: string): Promise<void> {
  if (!isPrivateBlobStoreConfigured() || getEnvironment() === "e2e") {
    return;
  }

  await Promise.all([
    ...getUserBlobFolders(userId).map((prefix) => deleteFolderPage({ prefix })),
    deleteMovedPictures(userId),
  ]);

  await deleteTakesAndRecordings(userId);
}
