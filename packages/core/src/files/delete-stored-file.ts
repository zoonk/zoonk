import "server-only";
import { del } from "@vercel/blob";
import { getPrivateBlobStore } from "@zoonk/utils/private-blob-store";
import { getPrivateBlobPathname } from "@zoonk/utils/user-blobs";

/** Deletes a picture or clip we stored, private or public. */
export async function deleteStoredFile({ url }: { url: string }): Promise<void> {
  await (getPrivateBlobPathname(url) ? del(url, getPrivateBlobStore()) : del(url));
}
