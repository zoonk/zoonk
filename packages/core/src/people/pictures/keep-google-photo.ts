import "server-only";
import { db } from "@zoonk/db";
import { type RefusedUsage, isRefusedUsage } from "../../entitlements/contract";
import { isGooglePicture } from "../_utils/uploaded-picture";
import { fetchGooglePicture } from "./_utils/google-picture";
import { preparePicture } from "./_utils/prepare-picture";
import {
  type Place,
  claimPlace,
  expirePicture,
  getPictureName,
  putPicture,
  toPictureChange,
} from "./_utils/put-picture";

async function readGooglePhoto(userId: string): Promise<string | null> {
  const user = await db.query.users.findFirst({ columns: { image: true }, where: { id: userId } });

  const url = user?.image ?? null;
  return isGooglePicture(url) ? url : null;
}

/** `ready`: their photo is ours by now, or they have none from Google. */
export type KeptPhoto =
  | RefusedUsage
  | { status: "pictureRefused" }
  | { status: "ready" }
  | { status: "unreadable" };

/**
 * Puts the picture from someone's Google account through what an upload goes through, right before
 * others may see it. `userId` is the session's.
 */
export async function keepGooglePhoto(userId: string): Promise<KeptPhoto> {
  const source = await readGooglePhoto(userId);

  if (!source) {
    return { status: "ready" };
  }

  const place = { target: { kind: "photo" }, userId } satisfies Place;
  const name = getPictureName({ source, userId });
  const change = toPictureChange({ ...place, input: source });

  if ((await claimPlace({ ...place, change, name })) !== "claimed") {
    return { status: "ready" };
  }

  const bytes = await fetchGooglePicture(source);
  const picture = bytes && (await preparePicture({ bytes, kind: "photo" }));

  if (!picture) {
    return { status: "unreadable" };
  }

  const result = await putPicture({ ...place, ...picture, change, isChosen: false, name });

  if (isRefusedUsage(result) || result.status === "pictureRefused") {
    return result;
  }

  await expirePicture(userId);
  return { status: "ready" };
}
