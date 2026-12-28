import "server-only";
import { safeAsync } from "@zoonk/utils/error";
import { logWarning } from "@zoonk/utils/logger";
import sharp, { type Sharp } from "sharp";

const MAX_PIXELS = 64_000_000;
const PHOTO_EDGE = 640;
const PROJECT_EDGE = 1600;
const CHECK_EDGE = 768;
const QUALITY = 85;

export type PictureKind = "photo" | "project";

type PreparedPicture = {
  /** What the check reads: small, on white, as JPEG. */
  forCheck: Buffer;
  /** What's stored: upright, without the camera's data, as WebP. */
  stored: Buffer;
};

/** A photo is a square around what draws the eye, which is the face in a picture of one person. */
function fit({ kind, picture }: { kind: PictureKind; picture: Sharp }): Sharp {
  return kind === "photo"
    ? picture.resize({
        fit: "cover",
        height: PHOTO_EDGE,
        position: sharp.strategy.attention,
        width: PHOTO_EDGE,
      })
    : picture.resize({
        fit: "inside",
        height: PROJECT_EDGE,
        width: PROJECT_EDGE,
        withoutEnlargement: true,
      });
}

/** Null for a file that isn't a picture we can open. */
export async function preparePicture({
  bytes,
  kind,
}: {
  bytes: Uint8Array;
  kind: PictureKind;
}): Promise<PreparedPicture | null> {
  const { data, error } = await safeAsync(async () => {
    const upright = sharp(bytes, { limitInputPixels: MAX_PIXELS }).autoOrient();
    const stored = await fit({ kind, picture: upright }).webp({ quality: QUALITY }).toBuffer();

    const forCheck = await sharp(stored)
      .resize({ fit: "inside", height: CHECK_EDGE, width: CHECK_EDGE, withoutEnlargement: true })
      .flatten({ background: "white" })
      .jpeg({ quality: QUALITY })
      .toBuffer();

    return { forCheck, stored };
  });

  if (error) {
    logWarning("Someone's picture for their page couldn't be opened", error.name);
  }

  return data;
}
