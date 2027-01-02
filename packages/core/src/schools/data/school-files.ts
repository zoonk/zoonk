import "server-only";
import { del, list } from "@vercel/blob";
import { getPrivateBlobStore, isPrivateBlobStoreConfigured } from "@zoonk/utils/private-blob-store";
import { splitEvenly } from "@zoonk/utils/split-evenly";

/** Where everything anyone sent to a school is, and nothing of another's. */
export function getSchoolFolder(schoolId: string): string {
  return `schools/${schoolId}/`;
}

/** Only our own machines have no store, and nothing is ever kept there. */
export function hasStore(): boolean {
  return isPrivateBlobStoreConfigured() || Boolean(process.env.VERCEL);
}

/** Every file in a school's folder, or in one of its records' own, a page of the store at a time. */
export async function* listSchoolFiles(prefix: string): AsyncGenerator<string[]> {
  if (!hasStore()) {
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

const ANSWERS = "messages/";

/**
 * Every file sent for these copies of messages, also one that was replaced or never became an answer. Each is
 * in the folder of its copy.
 */
export async function listAnswerFiles({
  deliveryIds,
  schoolId,
}: {
  deliveryIds: ReadonlySet<string>;
  schoolId: string;
}): Promise<string[]> {
  const folder = `${getSchoolFolder(schoolId)}${ANSWERS}`;
  const files: string[] = [];

  if (deliveryIds.size === 0) {
    return files;
  }

  for await (const paths of listSchoolFiles(folder)) {
    files.push(
      ...paths.filter((path) => deliveryIds.has(path.slice(folder.length).split("/", 1)[0] ?? "")),
    );
  }

  return files;
}

const MOST_AT_ONCE = 100;

/** One that's gone already is no error, so work that died halfway goes on. Another school's path is left alone. */
export async function deleteSchoolFiles({
  paths,
  schoolId,
}: {
  paths: readonly string[];
  schoolId: string;
}): Promise<number> {
  const own = paths.filter((path) => path.startsWith(getSchoolFolder(schoolId)));

  if (own.length === 0 || !hasStore()) {
    return 0;
  }

  for (const some of splitEvenly({ items: own, size: MOST_AT_ONCE })) {
    // oxlint-disable-next-line no-await-in-loop -- The store takes so many at a time.
    await del(some, getPrivateBlobStore());
  }

  return own.length;
}
