import { isWebUrl } from "@zoonk/utils/is-web-url";

/** People type an address without its `https://`. */
export function toWebAddress(typed: string): string {
  const address = typed.trim();
  return address === "" || /^https?:/iu.test(address) ? address : `https://${address}`;
}

/** Whether a browser would get anywhere with it: “careers” alone is no page on the web. */
export function isApplyAddress(typed: string): boolean {
  const address = toWebAddress(typed);
  return isWebUrl(address) && /[^.]\.[^.]/u.test(new URL(address).hostname);
}

/** An address as people read it. */
export function toShownAddress(url: string): string {
  return url.replace(/^https?:\/\/(?:www\.)?/iu, "").replace(/\/$/u, "");
}
