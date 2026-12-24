import { type PageTags } from "../../library/products/page-tags";
import { isHostedHelp, toRegistrableDomain } from "../../library/products/registrable-domain";
import { toHost, toPath } from "../../library/products/site-addresses";

/** Where a company explains how to use what it sells, by the name such a place has. */
const HELP =
  /^(?:academy|aide|aiuto|ajuda|ayuda|destek|docs?|documentation|faqs?|guides?|help|help-?center|hilfe|kb|knowledge-?base|learn|manuals?|pomoc|support|tutorials?)$/iu;

const SHOP = /^(?:boutique|loja|negozio|shop|sklep|store|tienda)$/iu;
const LANGUAGE = /^[a-z]{2}(?:-[a-z]{2})?$/iu;

/** The address of a place of its own, such as `help.acme.com`; null for another page of the site. */
function readOwnHost({ home, name, url }: { home: string; name: RegExp; url: string }) {
  const [label = ""] = toHost(url).split(".");
  return toHost(url) !== toHost(home) && name.test(label) ? `https://${toHost(url)}/` : null;
}

/** The part of the site for it, such as `acme.com/en/help`, with everything under it. */
function readOwnPart({ home, url }: { home: string; url: string }): string | null {
  const parts = toPath(url).split("/").filter(Boolean);
  const place = LANGUAGE.test(parts[0] ?? "") ? 1 : 0;

  return toHost(url) === toHost(home) && HELP.test(parts[place] ?? "")
    ? new URL(`/${parts.slice(0, place + 1).join("/")}`, url).toString()
    : null;
}

/**
 * The company's own help center and shop that its home page links to, one of each, so nobody has to
 * look up an address we already saw. A help center can be kept at a host for those; anything else on
 * another domain is someone else's.
 */
export function pickLinkedSites({ home, links }: { home: string; links: PageTags["links"] }) {
  const domain = toRegistrableDomain(home);
  const own = links.filter((url) => domain !== null && toRegistrableDomain(url) === domain);

  const help = own.flatMap(
    (url) => readOwnHost({ home, name: HELP, url }) ?? readOwnPart({ home, url }) ?? [],
  );

  const hosted = links.filter((url) => isHostedHelp(url)).map((url) => `https://${toHost(url)}/`);
  const shops = own.flatMap((url) => readOwnHost({ home, name: SHOP, url }) ?? []);
  return [...[...help, ...hosted].slice(0, 1), ...shops.slice(0, 1)];
}
