import {
  IMAGE_CONTENT_TYPES,
  MAX_SOURCE_UPLOAD_BYTES,
} from "@zoonk/core/library/sources/source-limits";
import { safeAsync } from "@zoonk/utils/error";

const VIDEO_TYPES = ["video/mp4", "video/quicktime", "video/webm"];

/** Named one by one, so an iPhone hands over a JPEG instead of its own format. */
export const PICTURE_TYPES = [...IMAGE_CONTENT_TYPES, ...VIDEO_TYPES].join(",");

/** What a lesson draws at most, twice as sharp. */
const MAX_EDGE = 2400;
/** A phone's photo is several times this, and is sent smaller. */
const SENT_AS_IS_BYTES = 3_000_000;
const JPEG_QUALITY = 0.9;

export const isVideo = (file: File) => file.type.startsWith("video/");
const isImage = (file: File) => file.type.startsWith("image/");

/** The pictures and clips among what someone picked, dropped or pasted, in its order. */
export function listMedia(files: Iterable<File>): File[] {
  return [...files].filter((file) => isImage(file) || isVideo(file));
}

export async function toJpeg(canvas: OffscreenCanvas): Promise<File> {
  const blob = await canvas.convertToBlob({ quality: JPEG_QUALITY, type: "image/jpeg" });
  return new File([blob], "picture.jpg", { type: "image/jpeg" });
}

/** Somewhere to draw a picture of this shape, no larger than a lesson draws one. */
export function toCanvas({ height, width }: { height: number; width: number }): OffscreenCanvas {
  const scale = Math.min(1, MAX_EDGE / Math.max(height, width));
  return new OffscreenCanvas(Math.round(width * scale), Math.round(height * scale));
}

function drawPicture(source: ImageBitmap): OffscreenCanvas {
  const canvas = toCanvas(source);
  const context = canvas.getContext("2d");

  if (context) {
    // A JPEG has no transparency, and turns it black.
    context.fillStyle = "white";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(source, 0, 0, canvas.width, canvas.height);
  }

  return canvas;
}

export type ReadPicture = { file: File; height: number; width: number };

/** Upright, and small enough to go out on a phone's connection. Null when it isn't a picture. */
export async function readPicture(file: File): Promise<ReadPicture | null> {
  // oxlint-disable-next-line zoonk/no-silent-catch -- The person hears that this file can't be used.
  const { data: bitmap } = await safeAsync(() =>
    createImageBitmap(file, { imageOrientation: "from-image" }),
  );

  if (!bitmap) {
    return null;
  }

  const { height, width } = bitmap;
  const isKnown = IMAGE_CONTENT_TYPES.some((type) => type === file.type);

  if (isKnown && file.size <= Math.min(SENT_AS_IS_BYTES, MAX_SOURCE_UPLOAD_BYTES)) {
    bitmap.close();
    return { file, height, width };
  }

  const canvas = drawPicture(bitmap);
  bitmap.close();
  return { file: await toJpeg(canvas), height: canvas.height, width: canvas.width };
}
