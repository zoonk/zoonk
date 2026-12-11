import "server-only";
import { STAFF_REPAIR_SCOPE } from "@zoonk/auth/cli-login-contract";
import { prisma } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { logInfo, logWarning } from "@zoonk/utils/logger";
import sharp from "sharp";
import { readStoredFile } from "../files/read-stored-file";
import { uploadImageFile } from "../library/media/_utils/save-image-asset";
import { replaceImageFile } from "../library/media/check-image-asset";
import { discardUnshownFile } from "../library/media/media-checks";
import { getStaffActor } from "./get-staff-actor";

const PAGE_SIZE = 25;

export type PictureBackgroundRepair =
  | { status: "forbidden" | "missingScope" | "unauthorized" }
  | {
      status: "ready";
      checked: number;
      /** Pictures that showed the screen behind them, by id. */
      transparent: string[];
      repaired: number;
      /** Pictures whose stored file couldn't be read, by id; the page goes on without them. */
      unreadable: string[];
      /** The id to pass as `after` for the next page, or null after the last one. */
      next: string | null;
    };

async function isTransparent(image: Uint8Array): Promise<boolean> {
  const { isOpaque } = await sharp(image).stats();
  return !isOpaque;
}

async function repairPicture({
  apply,
  picture,
}: {
  apply: boolean;
  picture: { id: string; ownerId: string | null; url: string };
}): Promise<{ id: string; outcome: "opaque" | "transparent" | "repaired" | "unreadable" }> {
  const { data: stored, error } = await safeAsync(async () => {
    const { data } = await readStoredFile({ url: picture.url });
    return { data, transparent: await isTransparent(data) };
  });

  if (!stored) {
    logWarning("[images] Picture left out of the background repair: its file can't be read", {
      assetId: picture.id,
      error,
    });

    return { id: picture.id, outcome: "unreadable" };
  }

  const { data, transparent } = stored;

  if (!transparent) {
    return { id: picture.id, outcome: "opaque" };
  }

  if (!apply) {
    return { id: picture.id, outcome: "transparent" };
  }

  const file = await uploadImageFile({ image: data, ownerId: picture.ownerId });

  const repaired = await replaceImageFile({ assetId: picture.id, file, replacing: picture.url });

  if (!repaired) {
    await discardUnshownFile({ url: file.url });
  }

  return { id: picture.id, outcome: repaired ? "repaired" : "transparent" };
}

/**
 * Stores on white the lesson pictures saved with a transparent background, for a release repair by
 * a staff login: a page of pictures at a time, after the `after` id. A preview only reports which pictures
 * are transparent; applying needs the repair scope. A repaired picture gets a new file, so every
 * client and cache reads it again, and running it twice finds nothing left.
 */
export async function repairPictureBackgrounds({
  after,
  apply,
}: {
  after?: string;
  apply: boolean;
}): Promise<PictureBackgroundRepair> {
  const actor = await getStaffActor(apply ? STAFF_REPAIR_SCOPE : undefined);
  const identified = "userId" in actor ? actor : null;

  const audit = (fields: object) =>
    logInfo(
      JSON.stringify({
        actorUserId: identified?.userId ?? null,
        apply,
        clientId: identified?.clientId ?? null,
        event: "staff.picture-background-repair",
        ...fields,
      }),
    );

  if (actor.status !== "ready") {
    audit({ status: actor.status });
    return { status: actor.status };
  }

  const pictures = await prisma.mediaAsset.findMany({
    orderBy: { id: "asc" },
    select: { id: true, ownerId: true, url: true },
    take: PAGE_SIZE,
    where: { id: after ? { gt: after } : undefined, kind: "image" },
  });

  const results = await Promise.all(pictures.map((picture) => repairPicture({ apply, picture })));

  const idsWith = (outcomes: string[]) =>
    results.filter(({ outcome }) => outcomes.includes(outcome)).map(({ id }) => id);

  const transparent = idsWith(["transparent", "repaired"]);
  const repaired = idsWith(["repaired"]).length;
  const unreadable = idsWith(["unreadable"]);
  const next = pictures.length === PAGE_SIZE ? (pictures.at(-1)?.id ?? null) : null;

  audit({
    checked: pictures.length,
    repaired,
    status: "ready",
    transparent: transparent.length,
    unreadable: unreadable.length,
  });

  return { checked: pictures.length, next, repaired, status: "ready", transparent, unreadable };
}
