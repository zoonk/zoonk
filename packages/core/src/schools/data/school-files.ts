import "server-only";
import { list } from "@vercel/blob";
import { getPrivateBlobStore, isPrivateBlobStoreConfigured } from "@zoonk/utils/private-blob-store";

/** Where everything anyone sent to a school is, and nothing of another's. */
export function getSchoolFolder(schoolId: string): string {
  return `schools/${schoolId}/`;
}

/** Every file in a school's folder, or in one of its records' own, a page of the store at a time. */
export async function* listSchoolFiles(prefix: string): AsyncGenerator<string[]> {
  // Only our own machines have no store, and nothing is ever kept there.
  if (!isPrivateBlobStoreConfigured() && !process.env.VERCEL) {
    return;
  }

  let cursor: string | undefined;

  do {
    // oxlint-disable-next-line no-await-in-loop -- Each page starts where the one before ended.
    const page: Awaited<ReturnType<typeof list>> = await list({
      cursor,
      prefix,
      ...getPrivateBlobStore(),
    });

    yield page.blobs.map(({ pathname }) => pathname);
    ({ cursor } = page);
  } while (cursor);
}
