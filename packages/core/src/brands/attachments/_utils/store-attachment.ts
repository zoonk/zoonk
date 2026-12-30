import "server-only";
import { createHash } from "node:crypto";
import { put } from "@vercel/blob";
import { type BrandAttachment, db, tables } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { getPrivateBlobStore } from "@zoonk/utils/private-blob-store";
import { OWN_FILES_WEB_PATH, getPrivateImageFolder, toOwnFileUrl } from "@zoonk/utils/user-blobs";
import { type BrandActor } from "../../_utils/brand-actor";
import { type Attachment, type AttachmentProblem } from "../contract";
import { cleanClip } from "./clean-clip";
import { cleanPicture } from "./clean-picture";
import { deleteAttachmentFiles } from "./delete-attachment-files";

/** Long enough to come back to a lesson someone started. */
const KEPT_DAYS = 30;

/** How far the picture's shape may be from its clip's, from rounding when it was taken. */
const SHAPE_TOLERANCE = 0.02;

type Shape = { height: number; width: number };

export function digestFile(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("base64url");
}

function isSameShape(one: Shape, other: Shape): boolean {
  return Math.abs((one.width * other.height) / (one.height * other.width) - 1) <= SHAPE_TOLERANCE;
}

async function keepFile({
  bytes,
  contentType,
  ending,
  organizationId,
}: {
  bytes: Buffer;
  contentType: string;
  ending: string;
  organizationId: string;
}): Promise<string> {
  const { url } = await put(
    `${getPrivateImageFolder(organizationId)}${crypto.randomUUID()}.${ending}`,
    bytes,
    { access: "private", addRandomSuffix: false, contentType, ...getPrivateBlobStore() },
  );

  return url;
}

function toUrl(file: string): string {
  return toOwnFileUrl({ baseUrl: OWN_FILES_WEB_PATH, url: file });
}

export function toAttachment({
  clipUrl,
  durationMs,
  expiresAt,
  height,
  id,
  url,
  width,
}: BrandAttachment): Attachment {
  return {
    clip: clipUrl && durationMs !== null ? { durationMs, url: toUrl(clipUrl) } : null,
    expiresAt,
    height,
    id,
    url: toUrl(url),
    width,
  };
}

/** Cleans the files once and keeps them as they'll go live. Null when `id` is someone else's. */
export async function storeAttachment({
  actor: { organizationId, userId },
  clip: sentClip,
  id,
  picture: sentPicture,
}: {
  actor: Pick<BrandActor, "organizationId" | "userId">;
  clip?: Uint8Array;
  id?: string;
  picture: Uint8Array;
}): Promise<Attachment | { status: AttachmentProblem } | null> {
  const [picture, clip] = await Promise.all([
    cleanPicture(sentPicture),
    sentClip ? cleanClip(sentClip) : null,
  ]);

  if ("status" in picture) {
    return picture;
  }

  if (clip && "status" in clip) {
    return clip;
  }

  if (clip && !isSameShape(picture, clip)) {
    return { status: "pictureNotFromClip" };
  }

  const [url, clipUrl] = await Promise.all([
    keepFile({ bytes: picture.bytes, contentType: "image/webp", ending: "webp", organizationId }),
    clip ? keepFile({ ...clip, organizationId }) : null,
  ]);

  const [created] = await db
    .insert(tables.brandAttachments)
    .values({
      clipDigest: clip && digestFile(clip.bytes),
      clipUrl,
      digest: digestFile(picture.bytes),
      durationMs: clip?.durationMs,
      expiresAt: new Date(Date.now() + KEPT_DAYS * MS_PER_DAY),
      height: picture.height,
      id,
      organizationId,
      uploadedById: userId,
      url,
      width: picture.width,
    })
    .onConflictDoNothing()
    .returning();

  if (created) {
    return toAttachment(created);
  }

  // Sent twice at once: the first one is it.
  await deleteAttachmentFiles([{ clipUrl, url }]);
  return id ? findAttachment({ id, organizationId }) : null;
}

export async function findAttachment(where: {
  id: string;
  organizationId: string;
}): Promise<Attachment | null> {
  const found = await db.query.brandAttachments.findFirst({ where });
  return found ? toAttachment(found) : null;
}
