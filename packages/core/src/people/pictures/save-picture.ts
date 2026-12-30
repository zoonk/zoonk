import "server-only";
import { isRefusedUsage } from "../../entitlements/contract";
import { isOwnUploadPathname } from "../../library/sources/create-upload-token";
import { matchesSourceImageSignature } from "../../library/sources/source-image-signature";
import { deleteUploadedBlob, readUploadedBlob } from "../../library/sources/upload-blob";
import { loadOwnPage } from "../profile/_utils/own-page";
import { readPageOwner } from "../profile/_utils/page-owner";
import { type OwnPageWriteResult } from "../profile/write-result";
import { findWaitingChange } from "../safety/waiting-changes";
import { preparePicture } from "./_utils/prepare-picture";
import {
  type PictureTarget,
  type Place,
  claimPlace,
  expirePicture,
  getPictureName,
  putPicture,
  replacePicture,
  toPictureChange,
} from "./_utils/put-picture";

export type SavePictureResult =
  | OwnPageWriteResult
  /** It can't be on a public page. */
  | { status: "pictureRefused" }
  /** No picture we can open. */
  | { status: "unreadable" };

async function finish({ changed, target, userId }: Place & { changed: boolean }) {
  if (changed) {
    await expirePicture(userId);
  }

  const id = target.kind === "project" ? target.id : null;
  return { change: { changed, id, page: await loadOwnPage(userId) }, status: "saved" as const };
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

  const name = getPictureName({ source: pathname, userId });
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

  const result = await putPicture({ ...place, ...picture, change, isChosen: true, name });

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

  const removed = await replacePicture({
    ...place,
    change,
    isChecked: false,
    isChosen: false,
    url: null,
  });

  if (removed.status !== "put") {
    return { status: "notFound" };
  }

  return finish({ ...place, changed: removed.hadOne });
}
