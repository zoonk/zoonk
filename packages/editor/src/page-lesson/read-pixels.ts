import { type Pixels, SHORT_SIDE } from "./fit-ring";

/** What's drawn in a picture or a clip right now. Null while it loads, or for one kept elsewhere. */
export function readPixels(media: HTMLImageElement | HTMLVideoElement): Pixels | null {
  const [width, height] =
    media instanceof HTMLVideoElement
      ? [media.videoWidth, media.videoHeight]
      : [media.naturalWidth, media.naturalHeight];

  if (width === 0 || height === 0) {
    return null;
  }

  const scale = Math.min(1, SHORT_SIDE / Math.min(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const context = canvas.getContext("2d", { willReadFrequently: true });

  try {
    context?.drawImage(media, 0, 0, canvas.width, canvas.height);
    return context?.getImageData(0, 0, canvas.width, canvas.height) ?? null;
    // oxlint-disable-next-line zoonk/no-silent-catch -- A browser never lets a page read a picture from another address, and a ring goes there without it.
  } catch {
    return null;
  }
}
