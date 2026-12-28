import "server-only";
import { checkPagePicture } from "@zoonk/ai/tasks/people/check-page-picture";
import { type TransactionClient, db, eq, tables } from "@zoonk/db";
import { lockLearner } from "@zoonk/db/learner-writes";
import { safeAsync } from "@zoonk/utils/error";
import { getHashedUuid } from "@zoonk/utils/hashed-uuid";
import { logWarning } from "@zoonk/utils/logger";
import { getPagePictureFolder } from "@zoonk/utils/page-pictures";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { getUserSessionCacheTag } from "../../cache/tags";
import { claimAssist } from "../../entitlements/claim-usage";
import { deleteStoredFile } from "../../files/delete-stored-file";
import { uploadImage } from "../../images/upload-image";
import { isOwnUploadPathname } from "../../library/sources/create-upload-token";
import { matchesSourceImageSignature } from "../../library/sources/source-image-signature";
import { deleteUploadedBlob, readUploadedBlob } from "../../library/sources/upload-blob";
import { getSession } from "../../users/get-session";
import { isUploadedPicture } from "../_utils/uploaded-picture";
import { loadOwnPage } from "../profile/_utils/own-page";
import { type OwnPageWriteResult } from "../profile/write-result";
import { expirePage, owePageNotice } from "../publish/page-notice";
import { preparePicture } from "./_utils/prepare-picture";

export type PictureTarget = { kind: "photo" } | { id: string; kind: "project" };

export type SavePictureResult =
  | OwnPageWriteResult
  /** It can't be on a public page. */
  | { status: "pictureRefused" }
  /** No picture we can open. */
  | { status: "unreadable" };

type Place = { target: PictureTarget; userId: string };

async function readCurrent(
  { target, userId }: Place,
  client: TransactionClient = db,
): Promise<{ url: string | null } | null> {
  if (target.kind === "photo") {
    const user = await client.query.users.findFirst({
      columns: { image: true },
      where: { id: userId },
    });

    return user ? { url: user.image } : null;
  }

  const project = await client.query.projects.findFirst({
    columns: { imageUrl: true },
    where: { id: target.id, userId },
  });

  return project ? { url: project.imageUrl } : null;
}

/** Choosing a photo shows it, except on a page others read already: there its own switch decides. */
async function showNewPhoto({ tx, userId }: { tx: TransactionClient; userId: string }) {
  await tx
    .insert(tables.profiles)
    .values({ showsPhoto: true, userId })
    .onConflictDoUpdate({ set: { showsPhoto: true }, target: tables.profiles.userId });
}

/** Puts `url` there, or takes the picture off. Returns the one it replaced, or null when it's gone. */
async function replacePicture({ target, url, userId }: Place & { url: string | null }) {
  return db.transaction(async (tx) => {
    await lockLearner(tx, { userId });
    const current = await readCurrent({ target, userId }, tx);

    if (!current) {
      return null;
    }

    const profile = await tx.query.profiles.findFirst({
      columns: { publishedAt: true },
      where: { userId },
    });

    if (target.kind === "photo") {
      await tx.update(tables.users).set({ image: url }).where(eq(tables.users.id, userId));

      if (url && !profile?.publishedAt) {
        await showNewPhoto({ tx, userId });
      }
    } else {
      await tx
        .update(tables.projects)
        .set({ imageUrl: url })
        .where(eq(tables.projects.id, target.id));
    }

    if (profile?.publishedAt) {
      await owePageNotice(tx, { userId });
    }

    return current;
  });
}

/** A picture nobody can reach anymore. A failure leaves a file with no address, never a page undone. */
async function dropPicture(url: string | null): Promise<void> {
  if (!isUploadedPicture(url)) {
    return;
  }

  const { error } = await safeAsync(() => deleteStoredFile({ url }));

  if (error) {
    logWarning("A replaced page picture couldn't be deleted", error.name);
  }
}

async function finish({ changed, target, userId }: Place & { changed: boolean }) {
  if (changed) {
    revalidateCacheTags([getUserSessionCacheTag(userId)]);
    await expirePage({ userId });
  }

  const id = target.kind === "project" ? target.id : null;
  return { change: { changed, id, page: await loadOwnPage(userId) }, status: "saved" as const };
}

/** The upload's own id is in the name, so a request sent again finds what the first one made. */
function getPictureName({ pathname, userId }: { pathname: string; userId: string }): string {
  return `${getPagePictureFolder(userId)}${getHashedUuid(pathname)}.webp`;
}

function isMadeFrom({ name, url }: { name: string; url: string | null }): boolean {
  return Boolean(url?.includes(name.replace(/\.webp$/u, "")));
}

async function storePicture({
  forCheck,
  name,
  stored,
  userId,
}: {
  forCheck: Buffer;
  name: string;
  stored: Buffer;
  userId: string;
}) {
  const usage = await claimAssist();

  if (usage.status !== "allowed") {
    return usage;
  }

  const { refused } = await checkPagePicture({
    analytics: { contentScope: "personal", distinctId: userId },
    image: { data: new Uint8Array(forCheck), mediaType: "image/jpeg" },
  });

  if (refused) {
    return { status: "pictureRefused" as const };
  }

  const { data: url, error } = await uploadImage({ fileName: name, image: stored });

  if (error) {
    throw error;
  }

  return { status: "stored" as const, url };
}

async function getOwner() {
  const session = await getSession();

  if (!session) {
    return { status: "unauthorized" as const };
  }

  return session.user.isAnonymous
    ? { status: "accountNeeded" as const }
    : { status: "ready" as const, userId: session.user.id };
}

/**
 * The one way a picture gets on a page: turned upright, without its camera's data, checked, and
 * stored as ours. The photo is the account's picture everywhere.
 */
export async function savePagePicture({
  pathname,
  target,
}: {
  pathname: string;
  target: PictureTarget;
}): Promise<SavePictureResult> {
  const owner = await getOwner();

  if (owner.status !== "ready") {
    return owner;
  }

  const { userId } = owner;
  const place = { target, userId };

  if (!isOwnUploadPathname({ pathname, userId })) {
    return { status: "notFound" };
  }

  const name = getPictureName({ pathname, userId });
  const current = await readCurrent(place);

  if (!current) {
    return { status: "notFound" };
  }

  if (isMadeFrom({ name, url: current.url })) {
    return finish({ ...place, changed: false });
  }

  const blob = await readUploadedBlob(pathname);

  if (!blob) {
    const latest = await readCurrent(place);

    return latest && isMadeFrom({ name, url: latest.url })
      ? finish({ ...place, changed: false })
      : { status: "notFound" };
  }

  const picture = matchesSourceImageSignature(blob)
    ? await preparePicture({ bytes: blob.bytes, kind: target.kind })
    : null;

  if (!picture) {
    await deleteUploadedBlob(blob.url);
    return { status: "unreadable" };
  }

  const result = await storePicture({ ...picture, name, userId });

  if (result.status !== "stored") {
    if (result.status === "pictureRefused") {
      await deleteUploadedBlob(blob.url);
    }

    return result;
  }

  const replaced = await replacePicture({ ...place, url: result.url });

  await Promise.all([
    deleteUploadedBlob(blob.url),
    dropPicture(replaced ? replaced.url : result.url),
  ]);

  return replaced ? finish({ ...place, changed: true }) : { status: "notFound" };
}

/** The file goes too, not only its address. */
export async function removePagePicture(target: PictureTarget): Promise<OwnPageWriteResult> {
  const owner = await getOwner();

  if (owner.status !== "ready") {
    return owner;
  }

  const place = { target, userId: owner.userId };
  const removed = await replacePicture({ ...place, url: null });

  if (!removed) {
    return { status: "notFound" };
  }

  await dropPicture(removed.url);
  return finish({ ...place, changed: removed.url !== null });
}
