import { del, list } from "@vercel/blob";
import { type TransactionClient, and, or, prisma } from "@zoonk/db";
import { lockLearner } from "@zoonk/db/learner-writes";
import { chunk } from "@zoonk/utils/chunk";
import { getEnvironment } from "@zoonk/utils/environment";
import { getPrivateBlobStore, isPrivateBlobStoreConfigured } from "@zoonk/utils/private-blob-store";
import { getPrivateImageFolder, getUserBlobFolders } from "@zoonk/utils/user-blobs";

const PAGE_SIZE = 1000;
const DELETE_BLOBS_TIMEOUT_MS = 120_000;

type PrivateStore = ReturnType<typeof getPrivateBlobStore>;

/** A public upload, such as an exam notice, is shared with every learner, so it stays when its uploader goes. */
async function withoutSharedUploads(tx: TransactionClient, urls: string[]): Promise<string[]> {
  if (urls.length === 0) {
    return [];
  }

  const shared = await tx.orm.public.Source.where((row) =>
    and(row.blobUrl.in(urls), row.visibility.eq("public")),
  )
    .select("blobUrl")
    .all();

  const sharedUrls = new Set(shared.map((source) => source.blobUrl));

  return urls.filter((url) => !sharedUrls.has(url));
}

async function listFolderPages({
  cursor,
  prefix,
  store,
}: {
  cursor?: string;
  prefix: string;
  store: PrivateStore;
}): Promise<string[][]> {
  const page = await list({ cursor, limit: PAGE_SIZE, prefix, ...store });
  const urls = page.blobs.map((blob) => blob.url);

  return page.hasMore && page.cursor
    ? [urls, ...(await listFolderPages({ cursor: page.cursor, prefix, store }))]
    : [urls];
}

/** Pictures of a course moved from a guest stay in the guest's folder. */
async function findMovedPictures(tx: TransactionClient, userId: string): Promise<string[]> {
  const [pictures, maps] = await Promise.all([
    tx.orm.public.MediaAsset.where({ ownerId: userId }).select("url").all(),
    tx.orm.public.ChapterMindMap.where((row) =>
      row.chapter.some((chapter) =>
        and(chapter.ownerId.eq(userId), chapter.visibility.eq("private")),
      ),
    )
      .select("imageUrl", "thumbnailUrl")
      .all(),
  ]);

  const ownFolder = `/${getPrivateImageFolder(userId)}`;

  return [
    ...pictures.map((picture) => picture.url),
    ...maps.flatMap((map) => [map.imageUrl, map.thumbnailUrl]),
  ].filter((url): url is string => url !== null && !url.includes(ownFolder));
}

/**
 * A recording can still be on its way after the folders were emptied. A take claims its path
 * under the learner's lock before its upload. Deleting the takes under that lock finds every
 * claimed file. An upload that lands afterwards finds no take and deletes its own file.
 */
async function deleteTakesAndRecordings(
  tx: TransactionClient,
  { store, userIds }: { store: PrivateStore | null; userIds: string[] },
): Promise<void> {
  const takes = await tx.orm.public.SpokenTake.where((row) =>
    and(or(row.recordingPath.isNotNull(), row.recordingUrl.isNotNull()), row.userId.in(userIds)),
  )
    .select("recordingPath", "recordingUrl")
    .all();

  const files = takes
    .map((take) => take.recordingUrl ?? take.recordingPath)
    .filter((file): file is string => file !== null);

  const configuredStore = files.length > 0 ? (store ?? getPrivateBlobStore()) : null;

  await tx.orm.public.SpokenTake.where((row) => row.userId.in(userIds)).deleteAndCount();

  if (configuredStore) {
    await Promise.all(chunk(files, PAGE_SIZE).map((page) => del(page, configuredStore)));
  }
}

async function deleteListedFiles({
  pages,
  store,
  tx,
  userId,
}: {
  pages: string[][];
  store: PrivateStore;
  tx: TransactionClient;
  userId: string;
}): Promise<void> {
  for (const page of pages) {
    // oxlint-disable-next-line no-await-in-loop -- Keep one page's deletes in flight per learner.
    const urls = await withoutSharedUploads(tx, page);

    if (urls.length > 0) {
      // oxlint-disable-next-line no-await-in-loop -- Finish each page before deleting the next.
      await del(urls, store);
    }
  }

  const movedPictures = await findMovedPictures(tx, userId);

  if (movedPictures.length > 0) {
    await del(movedPictures, store);
  }
}

/** Listing can run before the lock. Only the transaction that still owns the learners deletes files. */
export async function prepareUserBlobDeletion(folderOwners: string[]) {
  if (getEnvironment() === "e2e") {
    return null;
  }

  if (!isPrivateBlobStoreConfigured()) {
    return async (tx: TransactionClient, userIds: string[]) => {
      if (userIds.length > 0) {
        await deleteTakesAndRecordings(tx, { store: null, userIds });
      }
    };
  }

  const store = getPrivateBlobStore();

  const folders = new Map(
    await Promise.all(
      folderOwners.map(async (userId) => {
        const pages = await Promise.all(
          getUserBlobFolders(userId).map((prefix) => listFolderPages({ prefix, store })),
        );

        return [userId, pages.flat()] as const;
      }),
    ),
  );

  return async (tx: TransactionClient, userIds: string[]): Promise<void> => {
    await Promise.all(
      userIds.flatMap((userId) => {
        const pages = folders.get(userId);
        return pages ? [deleteListedFiles({ pages, store, tx, userId })] : [];
      }),
    );

    if (userIds.length > 0) {
      await deleteTakesAndRecordings(tx, { store, userIds });
    }
  };
}

/**
 * Call before the account goes: its rows cascade away with it and nothing else would find the files
 * again. Idempotent, so a retried account deletion finishes it.
 */
export async function deleteUserBlobs(userId: string): Promise<void> {
  const deleteBlobs = await prepareUserBlobDeletion([userId]);

  if (deleteBlobs) {
    await prisma.transaction(
      async (tx) => {
        await lockLearner(tx, { userId });
        await deleteBlobs(tx, [userId]);
      },
      { timeout: DELETE_BLOBS_TIMEOUT_MS },
    );
  }
}
