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
import { digestFile } from "./store-attachment";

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

/** The same bytes that were reviewed, or null once they aren't. */
async function copyFile({
  digest,
  file,
  organizationId,
  teamOnly,
}: {
  digest: string;
  file: string;
  organizationId: string;
  teamOnly: boolean;
}): Promise<string | null> {
  const stored = await readUploadedBlob(file);

  if (!stored || digestFile(stored.bytes) !== digest) {
    return null;
  }

  const { bytes, contentType } = stored;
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

async function copyOne(
  { clipDigest, digest, teamOnly }: Attached,
  { clipUrl, durationMs, height, organizationId, url, width }: BrandAttachment,
): Promise<AttachedCopy | null> {
  const copy = { organizationId, teamOnly };

  const [picture, clip] = await Promise.all([
    copyFile({ ...copy, digest, file: url }),
    clipUrl && clipDigest ? copyFile({ ...copy, digest: clipDigest, file: clipUrl }) : null,
  ]);

  return picture && (clip !== null) === (clipDigest !== null)
    ? { clipUrl: clip, durationMs, height, organizationId, url: picture, width }
    : null;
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

  const copies = await Promise.all(
    rows.map(async (row) => {
      const one = wanted.get(row.id);
      return [row.id, one ? await copyOne(one, row) : null] as const;
    }),
  );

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

  const unused = [...copies.values()]
    .filter(({ url }) => !used.has(url))
    .flatMap(({ clipUrl, url }) => (clipUrl ? [url, clipUrl] : [url]));

  const { error } = await safeAsync(() =>
    Promise.all(unused.map((url) => deleteStoredFile({ url }))),
  );

  if (error) {
    reportFailure("A copy of a company's picture stayed though no lesson shows it", { error });
  }
}
