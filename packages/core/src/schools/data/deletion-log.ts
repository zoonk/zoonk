import "server-only";
import { randomUUID } from "node:crypto";
import { get, list, put } from "@vercel/blob";
import { getPrivateBlobStore } from "@zoonk/utils/private-blob-store";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { hasStore } from "./school-files";

/** Apart from `schools/`, which goes with each school. */
const FOLDER = "deleted-schools/";

const entrySchema = z.object({
  at: z.iso.datetime(),
  /** Null for the whole school. */
  personId: uuidSchema().nullable(),
  schoolId: uuidSchema(),
});

export type Deletion = z.output<typeof entrySchema>;

/**
 * What somebody chose to delete, by its id alone and outside the database, so a restored backup can be
 * cleaned before anyone opens it. Written before the deletion: one that died halfway is still known.
 */
export async function logDeletion(deleted: Pick<Deletion, "personId" | "schoolId">): Promise<void> {
  if (!hasStore()) {
    return;
  }

  const at = new Date().toISOString();

  await put(
    `${FOLDER}${at}-${randomUUID()}.json`,
    Buffer.from(JSON.stringify({ ...deleted, at } satisfies Deletion)),
    {
      access: "private",
      addRandomSuffix: false,
      contentType: "application/json",
      ...getPrivateBlobStore(),
    },
  );
}

async function readEntry(pathname: string): Promise<Deletion> {
  const file = await get(pathname, { access: "private", ...getPrivateBlobStore() });

  if (!file?.stream) {
    throw new Error(`The deletion ${pathname} couldn't be read.`);
  }

  return entrySchema.parse(await new Response(file.stream).json());
}

/** Every deletion ever chosen, the oldest first. */
export async function readDeletions(): Promise<Deletion[]> {
  const entries: Deletion[] = [];
  let cursor: string | undefined;

  do {
    // oxlint-disable-next-line no-await-in-loop -- Each page starts where the one before ended.
    const page: Awaited<ReturnType<typeof list>> = await list({
      cursor,
      prefix: FOLDER,
      ...getPrivateBlobStore(),
    });

    // oxlint-disable-next-line no-await-in-loop -- A page is a thousand at most.
    entries.push(...(await Promise.all(page.blobs.map(({ pathname }) => readEntry(pathname)))));
    ({ cursor } = page);
  } while (cursor);

  return entries;
}
