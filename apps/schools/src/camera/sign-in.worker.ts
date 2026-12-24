import { decodeQR } from "qr/decode.js";

const SIDE = 480;
const canvas = new OffscreenCanvas(SIDE, SIDE);
const context = canvas.getContext("2d", { willReadFrequently: true });

function readCard(frame: ImageBitmap) {
  const { height, width } = frame;

  if (!context) {
    return null;
  }

  const side = Math.min(width, height);
  context.drawImage(frame, (width - side) / 2, (height - side) / 2, side, side, 0, 0, SIDE, SIDE);

  try {
    const text = decodeQR(context.getImageData(0, 0, SIDE, SIDE));
    const url = URL.canParse(text) ? new URL(text) : null;
    return url?.pathname.endsWith("/card") && url.hash.length > 1 ? url.hash.slice(1) : null;
    // oxlint-disable-next-line zoonk/no-silent-catch -- Most frames have no readable QR code.
  } catch {
    return null;
  }
}

globalThis.addEventListener("message", ({ data: frame }: MessageEvent<ImageBitmap>) => {
  const link = readCard(frame);
  frame.close();
  // oxlint-disable-next-line unicorn/require-post-message-target-origin -- The worker answers only the page that made it.
  globalThis.postMessage(link);
});
