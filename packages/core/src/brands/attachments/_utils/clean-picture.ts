import "server-only";
import { safeAsync } from "@zoonk/utils/error";
import sharp from "sharp";
import { optimizeImage } from "../../../images/optimize-image";
import { matchesSourceImageSignature } from "../../../library/sources/source-image-signature";
import { IMAGE_CONTENT_TYPES } from "../../../library/sources/source-limits";
import { ATTACHMENT_LIMITS } from "../contract";

/** A picture that opens to more than this would take the server's memory. */
const MAX_PIXELS = 100_000_000;

export type CleanPicture = { bytes: Buffer; height: number; width: number };

/**
 * The picture as a lesson shows it: upright, no larger than it's drawn, and without what the camera
 * wrote in it.
 */
export async function cleanPicture(
  bytes: Uint8Array,
): Promise<CleanPicture | { status: "tooSmall" | "unreadable" }> {
  if (
    !IMAGE_CONTENT_TYPES.some((contentType) => matchesSourceImageSignature({ bytes, contentType }))
  ) {
    return { status: "unreadable" };
  }

  // oxlint-disable-next-line zoonk/no-silent-catch -- The person hears that this file can't be used.
  const { data: read } = await safeAsync(() =>
    sharp(bytes, { limitInputPixels: MAX_PIXELS }).metadata(),
  );

  if (!read || (read.pages ?? 1) > 1) {
    return { status: "unreadable" };
  }

  if (Math.max(read.width, read.height) < ATTACHMENT_LIMITS.minEdge) {
    return { status: "tooSmall" };
  }

  const { data } = await optimizeImage({
    background: "white",
    image: bytes,
    limitInputPixels: MAX_PIXELS,
    maxEdge: ATTACHMENT_LIMITS.edge,
  });

  if (!data) {
    return { status: "unreadable" };
  }

  const { height, width } = await sharp(data).metadata();
  return { bytes: data, height, width };
}
