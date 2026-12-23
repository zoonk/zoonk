import "server-only";
import { safeAsync } from "@zoonk/utils/error";
import sharp from "sharp";
import { optimizeImage } from "./optimize-image";

/** Twice what the largest mark on a page draws. */
const EDGE = 512;
/** A smaller picture blurs on a phone. */
const MIN_EDGE = 96;
/** A picture that opens to more than this would take the server's memory. */
const MAX_PIXELS = 50_000_000;
/** An SVG can point at files and addresses, so only pictures made of pixels are read. */
const FORMATS: ReadonlySet<string> = new Set(["avif", "gif", "heif", "jpeg", "png", "webp"]);

export type UnusableMark = { status: "tooSmall" | "unreadable" };

/** A picture someone chose as the mark of their company or school. */
export async function readMark(image: Uint8Array): Promise<Buffer | UnusableMark> {
  // oxlint-disable-next-line zoonk/no-silent-catch -- The person hears that this file can't be used.
  const { data: read } = await safeAsync(() =>
    sharp(image, { limitInputPixels: MAX_PIXELS }).metadata(),
  );

  if (!read || !FORMATS.has(read.format)) {
    return { status: "unreadable" };
  }

  if (Math.min(read.width, read.height) < MIN_EDGE) {
    return { status: "tooSmall" };
  }

  const { data } = await optimizeImage({ image, limitInputPixels: MAX_PIXELS, maxEdge: EDGE });
  return data ?? { status: "unreadable" };
}
