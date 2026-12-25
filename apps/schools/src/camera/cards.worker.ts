import { toGray } from "@zoonk/paper-scan/gray-image";
import { type SeenCard, readCards } from "@zoonk/paper-scan/read-cards";
import { takePixels } from "./frame-pixels";

/** Every card in one frame, with the frame's size its corners are in. */
export type CardsReading = { cards: SeenCard[]; height: number; width: number };

globalThis.addEventListener("message", ({ data: frame }: MessageEvent<ImageBitmap>) => {
  const { height, width } = frame;
  const pixels = takePixels(frame);
  const cards = pixels ? readCards(toGray(pixels)) : [];
  // oxlint-disable-next-line unicorn/require-post-message-target-origin -- A worker answers only the page that made it.
  globalThis.postMessage({ cards, height, width } satisfies CardsReading);
});
