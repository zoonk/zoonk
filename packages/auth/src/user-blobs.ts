import { del, list } from "@vercel/blob";
import { type TransactionClient, db, matching, tables } from "@zoonk/db";
import { lockLearner } from "@zoonk/db/learner-writes";
import { chunk } from "@zoonk/utils/chunk";
import { getEnvironment } from "@zoonk/utils/environment";
import { getPagePictureFolder } from "@zoonk/utils/page-pictures";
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

  const shared = await tx.query.sources.findMany({
    columns: { blobUrl: true },
    where: { blobUrl: { in: [...urls] }, visibility: "public" },
  });

  const sharedUrls = new Set(shared.map((source) => source.blobUrl));

  return urls.filter((url) => !sharedUrls.has(url));
}

async function listFolderPages({
  before,
  cursor,
  prefix,
  store,
}: {
  before?: Date;
  cursor?: string;
  prefix: string;
  /** Without one, the public store. */
  store?: PrivateStore;
}): Promise<string[][]> {
  const page = await list({ cursor, limit: PAGE_SIZE, prefix, ...store });

  const urls = page.blobs
    .filter((blob) => !before || blob.uploadedAt < before)
    .map((blob) => blob.url);

  return page.hasMore && page.cursor
    ? [urls, ...(await listFolderPages({ before, cursor: page.cursor, prefix, store }))]
    : [urls];
}

/** Pictures of a course moved from a guest stay in the guest's folder. */
async function findMovedPictures(tx: TransactionClient, userId: string): Promise<string[]> {
  const [pictures, maps] = await Promise.all([
    tx.query.mediaAssets.findMany({ columns: { url: true }, where: { ownerId: userId } }),
    tx.query.chapterMindMaps.findMany({
      columns: { imageUrl: true, thumbnailUrl: true },
      where: { chapter: { ownerId: userId, visibility: "private" } },
    }),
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
  const takes = await tx.query.spokenTakes.findMany({
    columns: { recordingPath: true, recordingUrl: true },
    where: {
      OR: [{ recordingPath: { isNotNull: true } }, { recordingUrl: { isNotNull: true } }],
      userId: { in: [...userIds] },
    },
  });

  const files = takes
    .map((take) => take.recordingUrl ?? take.recordingPath)
    .filter((file): file is string => file !== null);

  const configuredStore = files.length > 0 ? (store ?? getPrivateBlobStore()) : null;

  await tx.delete(tables.spokenTakes).where(matching.spokenTakes({ userId: { in: [...userIds] } }));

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
 * Everything someone put on their page, which the public store keeps under their own folder, or what
 * was there `before` a moment. Nobody can add a picture where uploads have no store.
 */
export async function deletePagePictures(
  userId: string,
  { before }: { before?: Date } = {},
): Promise<void> {
  if (getEnvironment() === "e2e" || !isPrivateBlobStoreConfigured()) {
    return;
  }

  const pages = await listFolderPages({ before, prefix: getPagePictureFolder(userId) });
  await Promise.all(pages.filter((urls) => urls.length > 0).map((urls) => del(urls)));
}

/**
 * Call before the account goes: its rows cascade away with it and nothing else would find the files
 * again. Idempotent, so a retried account deletion finishes it.
 */
export async function deleteUserBlobs(userId: string): Promise<void> {
  const deleteBlobs = await prepareUserBlobDeletion([userId]);

  if (deleteBlobs) {
    await db.transaction(
      async (tx) => {
        await lockLearner(tx, { userId });
        await deleteBlobs(tx, [userId]);
      },
      { timeoutMs: DELETE_BLOBS_TIMEOUT_MS },
    );
  }
}
