import { readVideoAddress } from "@zoonk/utils/video-address";

/** On a line of its own over the page's words, where only its HTML had it. */
const LINE = /^\[Video\]\((?<address>https:\/\/[^\s)]{1,2000})\)$/mu;

/** A page's words with the video on it, which its own Markdown often leaves out. */
export const writeVideo = (text: string, address: string | null): string =>
  address ? `[Video](${address})\n\n${text}` : text;

/** The video on a page, and its words without it. */
export function takeVideo(text: string): { address: string | null; text: string } {
  const address = LINE.exec(text)?.groups?.address ?? null;

  return address && readVideoAddress(address)
    ? { address, text: text.replace(LINE, "").trim() }
    : { address: null, text };
}
