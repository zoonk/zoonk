import { toSourceUrl } from "../../../library/sources/fetch-document";

const IS_WEB = /^https?:\/\//iu;

/** What someone typed as an address anyone can open, or null. */
export function toLinkAddress(typed: string): string | null {
  const address = typed.trim();

  return toSourceUrl(
    IS_WEB.test(address) ? address.replace(/^http:/iu, "https:") : `https://${address}`,
  );
}
