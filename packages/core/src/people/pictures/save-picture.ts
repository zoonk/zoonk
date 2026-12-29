import "server-only";
import { checkPagePicture } from "@zoonk/ai/tasks/people/check-page-picture";
import { type TransactionClient, db, eq, tables } from "@zoonk/db";
import { lockLearner } from "@zoonk/db/learner-writes";
import { getHashedUuid } from "@zoonk/utils/hashed-uuid";
import { getPagePictureFolder } from "@zoonk/utils/page-pictures";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { getUserSessionCacheTag } from "../../cache/tags";
import { claimAssist } from "../../entitlements/claim-usage";
import { type RefusedUsage, isRefusedUsage } from "../../entitlements/contract";
import { uploadImage } from "../../images/upload-image";
import { isOwnUploadPathname } from "../../library/sources/create-upload-token";
import { matchesSourceImageSignature } from "../../library/sources/source-image-signature";
import { deleteUploadedBlob, readUploadedBlob } from "../../library/sources/upload-blob";
import { settlePageMission } from "../mission/settle-page-mission";
import { loadOwnPage } from "../profile/_utils/own-page";
import { readPageOwner } from "../profile/_utils/page-owner";
import { type OwnPageWriteResult } from "../profile/write-result";
import { expirePage, owePageNotice } from "../publish/page-notice";
import { owePictureRemoval } from "../publish/page-removal";
import {
  type PageChange,
  askForCheck,
  claimChange,
  endWaiting,
  findWaitingChange,
  followCheck,
  overtakeWaiting,
  runOwnCheck,
  toPageChange,
} from "../safety/waiting-changes";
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
  client: TransactionClient,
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

/** What's decided when a picture is chosen or taken off. */
function toPictureChange({ input, target, userId }: Place & { input: string | null }): PageChange {
  const about = [target.kind === "photo" ? "photo" : `${target.id}:picture`];
  return toPageChange({ about, input, userId });
}

type Replaced = { status: "gone" } | { status: "overtaken" } | { hadOne: boolean; status: "put" };

/**
 * Puts `url` there, or takes the picture off. `gone`: there's no such project anymore. `overtaken`:
 * they chose another picture, or took it off, while this one was being checked.
 */
async function replacePicture({
  change,
  isChecked,
  target,
  url,
  userId,
}: Place & { change: PageChange; isChecked: boolean; url: string | null }): Promise<Replaced> {
  return db.transaction(async (tx): Promise<Replaced> => {
    await lockLearner(tx, { userId });

    if (isChecked && !(await findWaitingChange(change, tx))) {
      return { status: "overtaken" };
    }

    const current = await readCurrent({ target, userId }, tx);
    await overtakeWaiting(tx, change);
    await endWaiting(tx, change);

    if (!current) {
      return { status: "gone" };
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

    await owePictureRemoval(tx, { pictures: [current.url], userId });
    await settlePageMission(tx, { userId });
    return { hadOne: current.url !== null, status: "put" };
  });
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

type Prepared = Place & {
  change: PageChange;
  /** Its two sizes: one for the check and one to keep. */
  forCheck: Buffer;
  name: string;
  stored: Buffer;
};

type PictureCheck = RefusedUsage | { status: "passed" } | { status: "pictureRefused" };

async function checkPicture({
  checkId,
  forCheck,
  userId,
}: Pick<Prepared, "forCheck" | "userId"> & { checkId: string }): Promise<PictureCheck> {
  const usage = await claimAssist(checkId);

  if (isRefusedUsage(usage)) {
    return usage;
  }

  if (usage.status !== "allowed") {
    throw new Error("Only a signed-in person's pictures are checked");
  }

  const { refused } = await checkPagePicture({
    analytics: { contentScope: "personal", distinctId: userId },
    image: { data: new Uint8Array(forCheck), mediaType: "image/jpeg" },
  });

  return { status: refused ? "pictureRefused" : "passed" };
}

async function storePicture({
  change,
  name,
  stored,
  target,
  userId,
}: Omit<Prepared, "forCheck">): Promise<Replaced> {
  const { data: url, error } = await uploadImage({ fileName: name, image: stored });

  if (error) {
    throw error;
  }

  const replaced = await replacePicture({ change, isChecked: true, target, url, userId });

  if (replaced.status !== "put") {
    await owePictureRemoval(db, { pictures: [url], userId });
  }

  return replaced;
}

/** Of one upload sent twice, the first is checked, and the second waits for its answer. */
async function putPicture(
  picture: Prepared,
): Promise<Exclude<PictureCheck, { status: "passed" }> | Replaced> {
  const { change, forCheck, stored, userId } = picture;

  const asked = await db.transaction(async (tx) => {
    await lockLearner(tx, { userId });

    return (await findWaitingChange(change, tx))
      ? askForCheck(tx, { change, subject: stored.toString("base64") })
      : null;
  });

  if (!asked) {
    return { status: "overtaken" };
  }

  if (asked.status === "theirs") {
    await followCheck(change, asked.checkId);
    return putPicture(picture);
  }

  const check: PictureCheck =
    asked.status === "answered"
      ? { status: asked.refused.includes(true) ? "pictureRefused" : "passed" }
      : await runOwnCheck({
          check: () => checkPicture({ checkId: asked.checkId, forCheck, userId }),
          checkId: asked.checkId,
          toAnswer: (result) => (isRefusedUsage(result) ? null : [result.status !== "passed"]),
          userId,
        });

  return check.status === "passed" ? storePicture(picture) : check;
}

/** From here on, a picture chosen after this one overtakes it, however long this one takes to read. */
async function claimPlace({
  change,
  name,
  target,
  userId,
}: Place & { change: PageChange; name: string }): Promise<"claimed" | "gone" | "put"> {
  return db.transaction(async (tx) => {
    await lockLearner(tx, { userId });
    const current = await readCurrent({ target, userId }, tx);

    if (!current) {
      return "gone";
    }

    if (isMadeFrom({ name, url: current.url })) {
      return "put";
    }

    await claimChange(tx, change);
    return "claimed";
  });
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
  const owner = await readPageOwner();

  if (owner.status !== "ready") {
    return owner;
  }

  const { userId } = owner;
  const place = { target, userId };

  if (!isOwnUploadPathname({ pathname, userId })) {
    return { status: "notFound" };
  }

  const name = getPictureName({ pathname, userId });
  const change = toPictureChange({ ...place, input: pathname });
  const claim = await claimPlace({ ...place, change, name });

  if (claim !== "claimed") {
    return claim === "gone" ? { status: "notFound" } : finish({ ...place, changed: false });
  }

  const blob = await readUploadedBlob(pathname);

  if (!blob) {
    // The same upload sent before was put there meanwhile, or a later choice overtook it.
    return (await findWaitingChange(change))
      ? { status: "notFound" }
      : finish({ ...place, changed: false });
  }

  const picture = matchesSourceImageSignature(blob)
    ? await preparePicture({ bytes: blob.bytes, kind: target.kind })
    : null;

  if (!picture) {
    await deleteUploadedBlob(blob.url);
    return { status: "unreadable" };
  }

  const result = await putPicture({ ...place, ...picture, change, name });

  if (isRefusedUsage(result)) {
    return result;
  }

  await deleteUploadedBlob(blob.url);

  if (result.status === "pictureRefused") {
    return result;
  }

  return result.status === "gone"
    ? { status: "notFound" }
    : finish({ ...place, changed: result.status === "put" });
}

/** The file goes too, not only its address. */
export async function removePagePicture(target: PictureTarget): Promise<OwnPageWriteResult> {
  const owner = await readPageOwner();

  if (owner.status !== "ready") {
    return owner;
  }

  const place = { target, userId: owner.userId };
  const change = toPictureChange({ ...place, input: null });
  const removed = await replacePicture({ ...place, change, isChecked: false, url: null });

  if (removed.status !== "put") {
    return { status: "notFound" };
  }

  return finish({ ...place, changed: removed.hadOne });
}
