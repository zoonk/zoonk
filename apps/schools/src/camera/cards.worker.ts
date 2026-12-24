import { toGray } from "@zoonk/paper-scan/gray-image";
import { type SeenCard, readCards } from "@zoonk/paper-scan/read-cards";

/** Every card in one frame, with the frame's size its corners are in. */
export type CardsReading = { cards: SeenCard[]; height: number; width: number };

let canvas: OffscreenCanvas | null = null;

globalThis.addEventListener("message", ({ data: frame }: MessageEvent<ImageBitmap>) => {
  const { height, width } = frame;

  if (canvas?.width !== width || canvas.height !== height) {
    canvas = new OffscreenCanvas(width, height);
  }

  const context = canvas.getContext("2d", { willReadFrequently: true });
  context?.drawImage(frame, 0, 0);
  frame.close();

  const pixels = context?.getImageData(0, 0, width, height);
  const cards = pixels ? readCards(toGray(pixels)) : [];
  // oxlint-disable-next-line unicorn/require-post-message-target-origin -- A worker answers only the page that made it.
  globalThis.postMessage({ cards, height, width } satisfies CardsReading);
});
