import { readVideoAddress, toPlayerAddress } from "@zoonk/utils/video-address";

/** The first line of a page's words, where only we write one: its player's own address. */
const LINE = /^\[Video\]\((?<address>https:\/\/[^\s)]{1,2000})\)(?:\n|$)/u;

/** How a page starts whose video gives pictures of itself, which cost more to read than its words. */
export const PICTURED_VIDEO = "[Video](https://player.mux.com/";

/** A page's words with the video on it, which its own Markdown often leaves out. */
export const writeVideo = (text: string, address: string | null): string =>
  address ? `[Video](${address})\n\n${text}` : text;

/** As the writer's instructions call it. */
const TITLE = "The video on this page";

/** A video as one more page: each still, from `first` on, over what's said while it's on the screen. */
export const toVideoPage = (stills: readonly { words: string }[], first: number) => ({
  text: stills.map(({ words }, index) => `[picture ${first + index}] ${words}`).join("\n\n"),
  title: TITLE,
  url: null,
});

/** The video on a page, and its words without it. */
export function takeVideo(text: string): { address: string | null; text: string } {
  const address = LINE.exec(text)?.groups?.address ?? null;
  const video = address && readVideoAddress(address);

  return video && toPlayerAddress(video) === address
    ? { address, text: text.replace(LINE, "").trim() }
    : { address: null, text };
}
