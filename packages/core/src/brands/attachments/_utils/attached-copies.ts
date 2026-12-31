import "server-only";
import { put } from "@vercel/blob";
import { type BrandAttachment, type TransactionClient, db, tables } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { scopeCompanyKey } from "@zoonk/utils/identity-key";
import { reportFailure } from "@zoonk/utils/logger";
import { getPrivateBlobStore } from "@zoonk/utils/private-blob-store";
import { getPrivateImageFolder } from "@zoonk/utils/user-blobs";
import { type Attached } from "../../../content-fixes/handlers/lesson-screens/schema";
import { deleteStoredFile } from "../../../files/delete-stored-file";
import { COMPANY_WRITER } from "../../../library/courses/whole-course";
import { readUploadedBlob } from "../../../library/sources/upload-blob";
import { digestFile } from "./digest-file";

/** A picture's copy, where whoever opens its lesson can read it. */
type AttachedCopy = Pick<
  BrandAttachment,
  "clipUrl" | "durationMs" | "height" | "organizationId" | "url" | "width"
>;

export type AttachedCopies = ReadonlyMap<string, AttachedCopy>;

/** A picture both the team alone and everyone would see, which one copy can't be. */
export function findMixedPicture(attached: readonly Attached[]): string | null {
  const forEveryone = new Set(attached.flatMap(({ id, teamOnly }) => (teamOnly ? [] : [id])));
  return attached.find(({ id, teamOnly }) => teamOnly && forEveryone.has(id))?.id ?? null;
}

type Stored = NonNullable<Awaited<ReturnType<typeof readUploadedBlob>>>;

/** The same bytes that were reviewed, or null once they aren't. */
async function readReviewed({
  digest,
  file,
}: {
  digest: string;
  file: string;
}): Promise<Stored | null> {
  const stored = await readUploadedBlob(file);
  return stored && digestFile(stored.bytes) === digest ? stored : null;
}

async function copyFile(
  { bytes, contentType }: Stored,
  { organizationId, teamOnly }: { organizationId: string; teamOnly: boolean },
): Promise<string> {
  const name = `${crypto.randomUUID()}.${contentType.split("/").at(-1) ?? ""}`;
  const data = Buffer.from(bytes);

  const { url } = teamOnly
    ? await put(`${getPrivateImageFolder(organizationId)}${name}`, data, {
        access: "private",
        contentType,
        ...getPrivateBlobStore(),
      })
    : await put(`library/images/${name}`, data, { access: "public", contentType });

  return url;
}

/** Copies a picture with its clip, or neither. `made` hears of each file as it's there. */
async function copyOne(
  { clipDigest, digest, teamOnly }: Attached,
  { clipUrl, durationMs, height, organizationId, url, width }: BrandAttachment,
  made: string[],
): Promise<AttachedCopy | null> {
  const [picture, clip] = await Promise.all([
    readReviewed({ digest, file: url }),
    clipUrl && clipDigest ? readReviewed({ digest: clipDigest, file: clipUrl }) : null,
  ]);

  if (!picture || (clip !== null) !== (clipDigest !== null)) {
    return null;
  }

  const copy = async (file: Stored) => {
    const copied = await copyFile(file, { organizationId, teamOnly });
    made.push(copied);
    return copied;
  };

  const [shown, moving] = await settleAll([copy(picture), clip && copy(clip)]);
  return { clipUrl: moving, durationMs, height, organizationId, url: shown, width };
}

/** As `Promise.all`, but none is still on its way once it fails. */
async function settleAll<const Tasks extends readonly unknown[]>(tasks: Tasks) {
  // oxlint-disable-next-line zoonk/no-silent-catch -- The next line throws what one of them rejected with.
  await Promise.allSettled(tasks);
  return Promise.all(tasks);
}

async function deleteFiles(urls: readonly string[]): Promise<void> {
  const { error } = await safeAsync(() =>
    Promise.all(urls.map((url) => deleteStoredFile({ url }))),
  );

  if (error) {
    reportFailure("A copy of a company's picture stayed though no lesson shows it", { error });
  }
}

/**
 * Copies the pictures approved changes take, before the transaction that shows them. One whose files
 * aren't the reviewed ones has no copy, so nothing that takes it goes live.
 */
export async function copyAttached(attached: readonly Attached[]): Promise<AttachedCopies> {
  const wanted = new Map(attached.map((one) => [one.id, one]));

  if (wanted.size === 0 || findMixedPicture(attached)) {
    return new Map();
  }

  const rows = await db.query.brandAttachments.findMany({
    where: { id: { in: [...wanted.keys()] } },
  });

  const made: string[] = [];

  const { data: copies, error } = await safeAsync(() =>
    settleAll(
      rows.map(async (row) => {
        const one = wanted.get(row.id);
        return [row.id, one ? await copyOne(one, row, made) : null] as const;
      }),
    ),
  );

  if (error) {
    await deleteFiles(made);
    throw error;
  }

  return new Map(copies.flatMap(([id, copy]) => (copy ? [[id, copy] as const] : [])));
}

/** Makes each picture one a lesson can show, by the attachment's own id. */
export async function saveAttached(
  tx: TransactionClient,
  { attached, copies }: { attached: readonly Attached[]; copies: AttachedCopies },
): Promise<void> {
  const rows = attached.map(({ id, teamOnly }) => {
    const copy = copies.get(id);

    if (!copy) {
      throw new Error(`The picture ${id} was never copied`);
    }

    return {
      ...copy,
      id,
      kind: "image" as const,
      mimeType: "image/webp",
      model: COMPANY_WRITER,
      promptVersion: "attachment",
      reuseKey: scopeCompanyKey({
        key: `image:attachment:${id}`,
        organizationId: copy.organizationId,
        teamOnly,
      }),
      runId: "attachment",
      visibility: teamOnly ? ("private" as const) : ("public" as const),
    };
  });

  if (rows.length > 0) {
    await tx.insert(tables.mediaAssets).values(rows).onConflictDoNothing();
  }
}

/** A change that didn't apply, or one whose picture another copy already shows, leaves files behind. */
export async function deleteUnusedCopies(copies: AttachedCopies): Promise<void> {
  if (copies.size === 0) {
    return;
  }

  const live = await db.query.mediaAssets.findMany({
    columns: { url: true },
    where: { id: { in: [...copies.keys()] } },
  });

  const used = new Set(live.map(({ url }) => url));

  await deleteFiles(
    [...copies.values()]
      .filter(({ url }) => !used.has(url))
      .flatMap(({ clipUrl, url }) => (clipUrl ? [url, clipUrl] : [url])),
  );
}
