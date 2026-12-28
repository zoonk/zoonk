import { isWebUrl } from "./is-web-url";
import { normalizeString } from "./string";

/**
 * How each network writes the address of an account, without its protocol or a phone's or a
 * language's subdomain. `base` and `account` make the one address we keep, and `name` is the part
 * that names who it is, when that isn't all of `account`.
 */
const NETWORKS = [
  {
    base: "https://bsky.app/profile/",
    network: "bluesky",
    pattern: /^bsky\.app\/profile\/(?<account>[\w.:-]+)$/u,
  },
  {
    base: "https://discord.gg/",
    network: "discord",
    pattern: /^(?:discord\.gg|discord(?:app)?\.com\/invite)\/(?<account>[\w-]+)$/u,
  },
  {
    base: "https://www.facebook.com/",
    network: "facebook",
    pattern:
      /^(?:facebook|fb)\.com\/(?<account>(?:pages|people)\/(?<name>[^/]+)\/\d+|(?:groups|p)\/[^/]+|profile\.php\?id=\d+|[^/?]+(?<!\.php))$/u,
  },
  {
    base: "https://github.com/",
    network: "github",
    pattern: /^github\.com\/(?:orgs\/)?(?<account>[\w-]+)(?<inside>\/.+)?$/u,
  },
  {
    base: "https://www.instagram.com/",
    network: "instagram",
    pattern: /^instagram\.com\/(?<account>[\w.]+)$/u,
  },
  {
    base: "https://www.linkedin.com/",
    network: "linkedin",
    pattern:
      /^linkedin\.com\/(?<account>(?:company|in|school|showcase)\/(?<name>[^/]+))(?:\/.*)?$/u,
  },
  {
    base: "https://",
    network: "mastodon",
    pattern:
      /^(?<account>(?:(?:mastodon|mstdn)\.[^/]+|fosstodon\.org|hachyderm\.io|infosec\.exchange|mas\.to|techhub\.social)\/(?<name>@\w+))$/u,
  },
  {
    base: "https://",
    network: "medium",
    pattern: /^(?<account>medium\.com\/(?<name>@?[\w.-]+)|[\w-]+\.medium\.com)$/u,
  },
  {
    base: "https://www.pinterest.com/",
    network: "pinterest",
    pattern: /^pinterest\.(?:com?\.)?[a-z]{2,3}\/(?<account>\w+)$/u,
  },
  {
    base: "https://www.reddit.com/",
    network: "reddit",
    pattern: /^reddit\.com\/(?<account>(?:r|u|user)\/(?<name>[\w-]+))$/u,
  },
  {
    base: "https://t.me/",
    network: "telegram",
    pattern: /^(?:t|telegram)\.me\/(?:s\/)?(?<account>\w+|\+[\w-]+|joinchat\/[\w-]+)$/u,
  },
  {
    base: "https://www.threads.com/",
    network: "threads",
    pattern: /^threads\.(?:com|net)\/(?<account>@[\w.]+)$/u,
  },
  {
    base: "https://www.tiktok.com/",
    network: "tiktok",
    pattern: /^tiktok\.com\/(?<account>@[\w.-]+)$/u,
  },
  { base: "https://www.twitch.tv/", network: "twitch", pattern: /^twitch\.tv\/(?<account>\w+)$/u },
  {
    base: "https://",
    network: "whatsapp",
    pattern:
      /^(?<account>wa\.me\/(?:message\/\w+|\d+)|whatsapp\.com\/channel\/\w+|chat\.whatsapp\.com\/\w+)$/u,
  },
  { base: "https://x.com/", network: "x", pattern: /^(?:twitter|x)\.com\/(?<account>\w+)$/u },
  {
    base: "https://www.youtube.com/",
    network: "youtube",
    pattern:
      /^youtube\.com\/(?<account>(?:c|channel|user)\/(?<name>[^/]+)|[^/]+)(?:\/(?:about|community|featured|playlists|shorts|streams|videos))?$/u,
  },
] as const;

export type SocialNetwork = (typeof NETWORKS)[number]["network"];

/** Pages every network has at the place where an account's name goes. */
const NOT_ACCOUNTS = new Set(
  "about accounts ads business careers dialog directory discover downloads embed events explore features feed gaming hashtag help home i ideas intent jobs legal live login m marketplace new p pin playlist plugins policies premium pricing privacy proxy redirect reel reels results search security settings share sharer shorts signup sponsors stories support tag terms topic topics tos tr tv videos watch".split(
    " ",
  ),
);

/** An invite or a phone number, so its address never says whose it is. */
const UNNAMED = new Set<SocialNetwork>(["discord", "whatsapp"]);

const SUBDOMAIN = /^(?:www|m|mobile|web|old|api|[a-z]{2}(?:-[a-z]{2})?)\.(?=[^/]+\.)/u;
const MIN_NAME = 4;

type Account = {
  /** The address opens something in the account, such as a repository. */
  isInside: boolean;
  name: string;
  network: SocialNetwork;
  url: string;
};

function toCompact(name: string): string {
  return normalizeString(name).replaceAll(/[^\p{L}\p{N}]/gu, "");
}

function toPlace(url: URL): string {
  const phone = url.searchParams.get("phone")?.replaceAll(/\D/gu, "");
  const host = url.hostname.replace(SUBDOMAIN, "");

  if (phone && host === "whatsapp.com") {
    return `wa.me/${phone}`;
  }

  const id = url.pathname === "/profile.php" ? url.searchParams.get("id") : null;
  const path = url.pathname.replace(/\/+$/u, "").replace(/^\/\+(?=\d+$)/u, "/");
  return `${host}${path}${id ? `?id=${id}` : ""}`;
}

function findAccount(address: string): Account | null {
  if (!isWebUrl(address)) {
    return null;
  }

  const place = toPlace(new URL(address));

  for (const { base, network, pattern } of NETWORKS) {
    const { account, inside, name = account } = pattern.exec(place)?.groups ?? {};

    if (account && name) {
      return NOT_ACCOUNTS.has(name.toLowerCase())
        ? null
        : { isInside: Boolean(inside), name: toCompact(name), network, url: `${base}${account}` };
    }
  }

  return null;
}

/**
 * The network an address belongs to and the account it opens, written one way and without tracking.
 * Null for a share button, a post or any other site.
 */
export function readSocialLink(address: string): { network: SocialNetwork; url: string } | null {
  const account = findAccount(address);
  return account && !account.isInside ? { network: account.network, url: account.url } : null;
}

/** Companies link to a founder's profile and to other people's repositories. */
function isInDoubt({ isInside, url }: Account): boolean {
  return isInside || url.startsWith("https://www.linkedin.com/in/");
}

/** "Ember & Clay" is @emberclayhq and @ember, never a word in the middle of its slogan. */
function sharesName({ known, name }: { known: string; name: string }): boolean {
  return (
    (known.length >= MIN_NAME && name.includes(known)) ||
    (name.length >= MIN_NAME && (known.startsWith(name) || known.endsWith(name)))
  );
}

/** A page quotes and credits other people, so of several accounts only one with its own name counts. */
function pickOwn({ accounts, names }: { accounts: readonly Account[]; names: readonly string[] }) {
  const likely = accounts.filter((account) => !isInDoubt(account));
  const [first] = likely;

  const isOnlyOne =
    first && (UNNAMED.has(first.network) || likely.every(({ url }) => url === first.url));

  return (
    accounts.find(({ name }) => names.includes(name)) ??
    likely.find(({ name }) => names.some((known) => sharesName({ known, name }))) ??
    (isOnlyOne ? first : null)
  );
}

/**
 * The accounts of whoever runs a page, out of all its links: one for each network, in the page's
 * order. `names` are what they're called, such as the site's name and its domain's.
 */
export function pickSocialLinks({
  links,
  names,
}: {
  links: readonly string[];
  names: readonly string[];
}): string[] {
  const accounts = links.flatMap((link) => findAccount(link) ?? []);
  const known = names.map((name) => toCompact(name)).filter(Boolean);
  const byNetwork = Map.groupBy(accounts, ({ network }) => network);

  return [...byNetwork.values()].flatMap(
    (found) => pickOwn({ accounts: found, names: known })?.url ?? [],
  );
}
