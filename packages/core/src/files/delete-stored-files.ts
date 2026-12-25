import "server-only";
import { del, list } from "@vercel/blob";
import { chunk } from "@zoonk/utils/chunk";
import { getPrivateBlobStore, isPrivateBlobStoreConfigured } from "@zoonk/utils/private-blob-store";
import { getPrivateBlobPathname } from "@zoonk/utils/user-blobs";

const AT_ONCE = 1000;

/** Deletes files we stored, private or public, as many as there are. */
export async function deleteStoredFiles(urls: readonly string[]): Promise<void> {
  const [ours, everyone] = [
    urls.filter((url) => getPrivateBlobPathname(url)),
    urls.filter((url) => !getPrivateBlobPathname(url)),
  ];

  await Promise.all([
    ...chunk(ours, AT_ONCE).map((page) => del(page, getPrivateBlobStore())),
    ...chunk(everyone, AT_ONCE).map((page) => del(page)),
  ]);
}

type Store = ReturnType<typeof getPrivateBlobStore>;

async function deleteFolder(prefix: string, store?: Store): Promise<void> {
  const { blobs, hasMore } = await list({ limit: AT_ONCE, prefix, ...store });

  if (blobs.length > 0) {
    await deleteStoredFiles(blobs.map(({ url }) => url));
  }

  // The first page is gone, so the next one is the first now.
  if (hasMore) {
    await deleteFolder(prefix, store);
  }
}

type Stored = {
  files: readonly string[];
  /** Everything whose private path starts with one of these. */
  folders: readonly string[];
  /** The same, on public addresses. */
  publicFolders: readonly string[];
};

/**
 * Owed as `removeFiles` by the write that forgets them, never called inside it: a write that fails keeps its rows,
 * and nothing brings back a file. What's gone already changes nothing.
 */
export async function removeStoredFiles({ files, folders, publicFolders }: Stored): Promise<void> {
  const inPrivate = isPrivateBlobStoreConfigured() ? folders : [];

  await Promise.all([
    deleteStoredFiles(files),
    ...inPrivate.map((prefix) => deleteFolder(prefix, getPrivateBlobStore())),
    ...publicFolders.map((prefix) => deleteFolder(prefix)),
  ]);
}
