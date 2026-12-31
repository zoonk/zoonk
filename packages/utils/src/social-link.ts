import { isWebUrl } from "./is-web-url";
import { type SocialNetwork, getSocialNetwork } from "./social-networks";

/** Facebook names some pages by a number in the query. Anything else there only tracks a click. */
const PAGE_PARAMETER = "id";

type Page = { label: string; link: string; name: SocialNetwork };

/**
 * Someone's own page on a social network, from the address they pasted, as one clean https link.
 * `unknown` isn't on a network we have a mark for, and `noPage` is the network's own front page.
 */
export function readSocialLink(
  typed: string,
): (Page & { status: "ready" }) | { label: string; status: "noPage" } | { status: "unknown" } {
  const address = typed.trim();
  const url = /^https?:/iu.test(address) ? address : `https://${address}`;
  const network = isWebUrl(url) ? getSocialNetwork(url) : null;

  if (!network) {
    return { status: "unknown" };
  }

  const { hostname, pathname, searchParams } = new URL(url);

  if (pathname === "/") {
    return { label: network.label, status: "noPage" };
  }

  const page = searchParams.get(PAGE_PARAMETER);
  const query = page ? `?${new URLSearchParams({ [PAGE_PARAMETER]: page }).toString()}` : "";
  return { ...network, link: `https://${hostname}${pathname}${query}`, status: "ready" };
}
