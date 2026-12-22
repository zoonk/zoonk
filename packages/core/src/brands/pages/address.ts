import { randomBytes } from "node:crypto";
import { type TransactionClient, prisma } from "@zoonk/db";
import { toSlug } from "@zoonk/utils/string";
import { parse } from "tldts";
import { isPublicUrl } from "../../library/sources/_utils/public-url";
import { siteAddress } from "../sites/host";

const RANDOM_SUFFIX_BYTES = 6;
const SLUG_BASE_LIMIT = 45;
/** What a startup puts around its own name to get a free domain: "getacme.com", "acmehq.com". */
const DOMAIN_AFFIX = /^(?:get|try|use|join|the|with|meet)-?|-?(?:app|hq|inc)$/gu;
const MIN_NAME_LENGTH = 3;
const RESERVED = /(?:^|\.)(?:zoonk\.(?:com|app|dev)|vercel\.app)$/u;

export function companyAddress(website: string) {
  const value = website.trim();
  const address = /^https?:\/\//iu.test(value) ? value : `https://${value}`;

  if (!URL.canParse(address) || /[\s\\]/u.test(value)) {
    return null;
  }

  const url = new URL(address);
  const hostname = url.hostname.replace(/\.$/u, "");
  const { domain, isIcann, isPrivate } = parse(hostname, { allowPrivateDomains: true });

  if (
    !isPublicUrl(url) ||
    !domain ||
    !(isIcann || isPrivate) ||
    RESERVED.test(hostname) ||
    !siteAddress(hostname)
  ) {
    return null;
  }

  return { domain, hostname, website: `https://${domain}/` };
}

export function customHostname(input: string) {
  if (/[\s/\\@:#?%]/u.test(input)) {
    return null;
  }

  return companyAddress(input)?.hostname ?? null;
}

function skeleton(slug: string) {
  return slug
    .replaceAll("-", "")
    .replaceAll("0", "o")
    .replaceAll("1", "l")
    .replaceAll("rn", "m")
    .replaceAll("vv", "w");
}

export async function lockNames(tx: TransactionClient) {
  await tx.$queryRaw`SELECT pg_advisory_xact_lock(51885, 0)::text`;
}

export async function checkName({
  tx,
  slug,
  organizationId,
}: {
  tx: TransactionClient;
  slug: string;
  organizationId?: string;
}): Promise<"reserved" | "taken" | "lookalike" | "available"> {
  const key = skeleton(slug);

  if (
    slug.startsWith("xn--") ||
    !siteAddress(`${slug}.zoonk.app`)?.slug ||
    slug !== siteAddress(`${slug}.zoonk.app`)?.slug ||
    !siteAddress(`${key}.zoonk.app`)?.slug ||
    key.includes("zoonk")
  ) {
    return "reserved";
  }

  const [match] = await tx.$queryRaw<{ slug: string }[]>`
 SELECT slug FROM organizations WHERE replace(replace(translate(slug,'01-','ol'),'rn','m'),'vv','w')=${key}
 AND id IS DISTINCT FROM ${organizationId ?? null}::uuid ORDER BY (slug=${slug}) DESC LIMIT 1`;

  if (!match) {
    return "available";
  }

  return match.slug === slug ? "taken" : "lookalike";
}

type Named = { domain: string; name: string };

/**
 * The names a website gives its company's page. A shorter one counts only when it's what the company
 * goes by: "getacme.com" is Acme's, and "theatre.com" isn't "atre". An address under a hosting
 * service, such as `acme.pages.dev`, is anyone's to open, so it gives its whole name alone.
 */
function namesOf({ domain, name }: Named) {
  const { domainWithoutSuffix, isPrivate } = parse(domain, { allowPrivateDomains: true });
  const label = domainWithoutSuffix ?? "";
  const short = label.replaceAll(DOMAIN_AFFIX, "");
  const goesByShort = short.length >= MIN_NAME_LENGTH && flat(toSlug(name)) === flat(short);

  return {
    short: isPrivate ? [] : [label, ...(goesByShort ? [short] : [])],
    whole: domain.replaceAll(".", "-"),
  };
}

function flat(slug: string) {
  return slug.replaceAll("-", "");
}

/**
 * Whether a name comes from the website its company proved, so nobody's page sits at an address
 * people read as someone else's. Staff give any other.
 */
export function isNameOfDomain({ slug, ...company }: Named & { slug: string }): boolean {
  const { short, whole } = namesOf(company);
  return [...short, ...short.map((name) => flat(name)), whole].includes(slug);
}

/**
 * The addresses someone claiming a page picks from. One staff gave it comes first, then the short
 * ones its website spells, and last the whole one it has had since it was made.
 */
export async function listPageNames({
  organizationId,
  slug,
  ...company
}: Named & { organizationId: string; slug: string }): Promise<string[]> {
  const { short, whole } = namesOf(company);
  const isKept = slug.startsWith(whole.slice(0, SLUG_BASE_LIMIT));
  const names = isKept ? [...short, slug] : [slug, ...short];

  const options = await Promise.all(
    [...new Set(names)].map(async (option) => ({
      isFree: (await checkName({ organizationId, slug: option, tx: prisma })) === "available",
      option,
    })),
  );

  return options.filter(({ isFree }) => isFree).map(({ option }) => option);
}

/**
 * The name a page has until someone proves its website: the whole address, such as `acme-com`.
 * Typing a website proves nothing, so the short one stays free for whoever proves it first.
 */
export async function reserveName({ domain, tx }: { domain: string; tx: TransactionClient }) {
  const whole = domain.replaceAll(".", "-");

  if ((await checkName({ slug: whole, tx })) === "available") {
    return whole;
  }

  const isReadable = !whole.startsWith("xn--") && !skeleton(whole).includes("zoonk");
  const base = isReadable ? whole.slice(0, SLUG_BASE_LIMIT) : "company";
  return `${base}-${randomBytes(RANDOM_SUFFIX_BYTES).toString("hex")}`;
}
