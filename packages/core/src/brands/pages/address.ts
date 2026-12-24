import { randomBytes } from "node:crypto";
import { type Sql, type TransactionClient, getAddressWhere, prisma, sql } from "@zoonk/db";
import { parse } from "tldts";
import { COURSE_LIST_CACHE_TAG } from "../../cache/tags";
import { isPublicUrl } from "../../library/sources/_utils/public-url";
import { siteHostTag, sitePageTags } from "../sites/get-site";
import { siteAddress } from "../sites/host";
import { readVerdict } from "./address-verdict";

const RANDOM_SUFFIX_BYTES = 6;
const SLUG_BASE_LIMIT = 45;
const MIN_NAME_LENGTH = 3;
const MAX_NAMES_INSIDE = 10;
/** One it uses and the ones it had, which stay its own for good. */
const MAX_ADDRESSES = 5;
/** Zoonk is a company with a page like any other, and only its own website may carry its name. */
export const OWN_DOMAIN = "zoonk.com";
const RESERVED = /(?:^|\.)(?:zoonk\.(?:app|dev)|vercel\.app)$/u;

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
    (domain !== OWN_DOMAIN && !siteAddress(hostname))
  ) {
    return null;
  }

  return { domain, hostname, website: `https://${domain}/` };
}

export function customHostname(input: string) {
  if (/[\s/\\@:#?%]/u.test(input)) {
    return null;
  }

  const address = companyAddress(input);
  return address && address.domain !== OWN_DOMAIN ? address.hostname : null;
}

function skeleton(slug: string) {
  return slug
    .replaceAll("-", "")
    .replaceAll("0", "o")
    .replaceAll("1", "l")
    .replaceAll("rn", "m")
    .replaceAll("vv", "w");
}

/** Words people read as Zoonk's own, such as `learn`, so only Zoonk's page may have one alone. */
const ZOONKS_OWN = new Set(
  [
    "about",
    "account",
    "accounts",
    "ask",
    "billing",
    "business",
    "careers",
    "certificates",
    "chat",
    "checkout",
    "community",
    "companies",
    "company",
    "contact",
    "course",
    "courses",
    "demo",
    "developers",
    "download",
    "exams",
    "feedback",
    "home",
    "jobs",
    "learn",
    "learning",
    "legal",
    "lessons",
    "me",
    "my",
    "news",
    "official",
    "pay",
    "payments",
    "press",
    "pricing",
    "privacy",
    "school",
    "schools",
    "search",
    "security",
    "settings",
    "shop",
    "signin",
    "signup",
    "start",
    "store",
    "subscribe",
    "team",
    "teams",
    "terms",
    "test",
    "today",
    "verify",
  ].map((word) => skeleton(word)),
);

export async function lockNames(tx: TransactionClient) {
  await tx.$queryRaw`SELECT pg_advisory_xact_lock(51885, 0)::text`;
}

/** `skeleton`, for a column. */
function looksOf(column: Sql) {
  return sql`replace(replace(translate(${column}, '01-', 'ol'), 'rn', 'm'), 'vv', 'w')`;
}

/**
 * The name a page got from being typed, before anyone proved its website. It gives way to a company
 * that proves a name like it, but the exact address of a page staff made to send stays with it: its
 * company may have it already, and must not find someone else's page there.
 */
function givesWayTo(slug: string) {
  return sql`EXISTS (
    SELECT 1 FROM brand_sites site
    WHERE site.organization_id = o.id
      AND site.claimed_at IS NULL
      AND o.slug = replace(o.domain, '.', '-')
      AND (site.prospected_at IS NULL OR o.slug <> ${slug})
  )`;
}

type NameStatus = "available" | "lookalike" | "reserved" | "taken";

/**
 * Whether a company can have a name nobody else has now or had before. `proven` is for someone who
 * shows it's theirs, or staff: names that pages got only from being typed don't count then, since
 * `moveAddress` moves them.
 */
export async function checkName({
  tx,
  domain,
  slug,
  organizationId,
  proven = false,
}: {
  tx: TransactionClient;
  /** The website the name is for. */
  domain?: string | null;
  slug: string;
  organizationId?: string;
  proven?: boolean;
}): Promise<NameStatus> {
  const key = skeleton(slug);

  if (
    slug.startsWith("xn--") ||
    !siteAddress(`${slug}.zoonk.app`)?.slug ||
    slug !== siteAddress(`${slug}.zoonk.app`)?.slug ||
    !siteAddress(`${key}.zoonk.app`)?.slug ||
    ((key.includes("zoonk") || ZOONKS_OWN.has(key)) && domain !== OWN_DOMAIN)
  ) {
    return "reserved";
  }

  const own = organizationId ?? null;

  const [match] = await tx.$queryRaw<{ slug: string }[]>(sql`
    SELECT slug FROM (
      SELECT o.slug FROM organizations o
      WHERE ${looksOf(sql`o.slug`)} = ${key}
        AND o.id IS DISTINCT FROM ${own}::uuid
        ${proven ? sql`AND NOT ${givesWayTo(slug)}` : sql``}
      UNION ALL
      SELECT past.slug FROM brand_past_addresses past
      WHERE ${looksOf(sql`past.slug`)} = ${key} AND past.organization_id IS DISTINCT FROM ${own}::uuid
    ) held
    ORDER BY (slug = ${slug}) DESC
    LIMIT 1
  `);

  if (!match) {
    return "available";
  }

  return match.slug === slug ? "taken" : "lookalike";
}

/**
 * Moves the pages whose typed name is, or looks like, one a company just proved: typing "ac.me"
 * must not keep "acme" from acme.com. Their private links follow them. Returns the pages moved.
 */
async function makeWay({
  organizationId,
  slug,
  tx,
}: {
  organizationId: string;
  slug: string;
  tx: TransactionClient;
}): Promise<{ id: string; slug: string }[]> {
  const moved = await tx.$queryRaw<{ id: string; slug: string }[]>(sql`
    SELECT o.id, o.slug FROM organizations o
    WHERE ${looksOf(sql`o.slug`)} = ${skeleton(slug)}
      AND o.id <> ${organizationId}::uuid
      AND ${givesWayTo(slug)}
  `);

  await Promise.all(
    moved.map((page) =>
      tx.organization.update({ data: { slug: withSuffix(page.slug) }, where: { id: page.id } }),
    ),
  );

  return moved;
}

/**
 * Gives a page an address `checkName` or `checkAddress` found free under the same lock. The one it
 * had goes on opening it. Returns the cached reads to expire once the write commits.
 */
export async function moveAddress({
  organizationId,
  slug,
  tx,
}: {
  organizationId: string;
  slug: string;
  tx: TransactionClient;
}): Promise<string[]> {
  const { slug: before } = await tx.organization.findUniqueOrThrow({
    where: { id: organizationId },
  });

  const moved = await makeWay({ organizationId, slug, tx });

  if (before !== slug) {
    await tx.brandPastAddress.deleteMany({ where: { organizationId, slug } });
    await tx.organization.update({ data: { slug }, where: { id: organizationId } });
    await tx.brandPastAddress.create({ data: { organizationId, slug: before } });
  }

  return [
    COURSE_LIST_CACHE_TAG,
    ...sitePageTags(organizationId),
    ...[before, slug].map((name) => siteHostTag(`${name}.zoonk.app`)),
    ...moved.flatMap((page) => [...sitePageTags(page.id), siteHostTag(`${page.slug}.zoonk.app`)]),
  ];
}

function withSuffix(base: string) {
  return `${base.slice(0, SLUG_BASE_LIMIT)}-${randomBytes(RANDOM_SUFFIX_BYTES).toString("hex")}`;
}

/** A company choosing its address: the website it proved, what it's called and whose row it is. */
export type AddressOwner = { domain: string; name: string; organizationId: string };

/**
 * The names a website gives its company's page, the short one first. An address under a hosting
 * service, such as `acme.pages.dev`, is anyone's to open, so it gives its whole name alone. Never
 * one that also takes the company's word or drops a dash: `getchase.com` and `cha-se.com` aren't
 * Chase.
 */
function namesOf(domain: string) {
  const { domainWithoutSuffix, isPrivate } = parse(domain, { allowPrivateDomains: true });

  return { short: isPrivate ? null : domainWithoutSuffix, whole: domain.replaceAll(".", "-") };
}

/** Whether a name is spelled by the website its company proved, which makes it theirs to have. */
export function isNameOfDomain({ domain, slug }: { domain: string; slug: string }): boolean {
  const { short, whole } = namesOf(domain);
  return slug === short || slug === whole;
}

/** Companies people already know here whose address is inside a name, such as Acme in `acme-help`. */
export function findNamesInside({ owner, slug }: { owner: AddressOwner; slug: string }) {
  return prisma.$queryRaw<{ domain: string | null; name: string }[]>(sql`
    SELECT o.domain, o.name FROM organizations o
    JOIN brand_sites site ON site.organization_id = o.id
    WHERE site.claimed_at IS NOT NULL
      AND site.removed_at IS NULL
      AND o.id <> ${owner.organizationId}::uuid
      AND length(o.slug) > ${MIN_NAME_LENGTH}
      AND strpos(${skeleton(slug)}, ${looksOf(sql`o.slug`)}) > 0
    ORDER BY length(o.slug) DESC
    LIMIT ${MAX_NAMES_INSIDE}
  `);
}

/**
 * Whether a company can have the address it picked. One from its own website, and any it already
 * has or had, is always its to take while nobody else has it. Any other also needs a verdict that it
 * isn't someone else's name: `unchecked` until `checkPickedAddress` asked for one. `full` when the
 * page already holds as many as a page may.
 */
export async function checkAddress({
  owner,
  slug,
  tx,
}: {
  owner: AddressOwner;
  slug: string;
  tx: TransactionClient;
}): Promise<"available" | "full" | "reserved" | "taken" | "unchecked"> {
  const { domain, organizationId } = owner;

  const held = await tx.organization.findFirst({
    where: { ...getAddressWhere(slug), id: organizationId },
  });

  if (held) {
    return "available";
  }

  const proven = isNameOfDomain({ domain, slug });
  const name = await checkName({ domain, organizationId, proven, slug, tx });

  if (name !== "available") {
    return name === "reserved" ? "reserved" : "taken";
  }

  if (proven) {
    return "available";
  }

  if (slug.length < MIN_NAME_LENGTH) {
    return "reserved";
  }

  const past = await tx.brandPastAddress.count({ where: { organizationId } });

  if (past + 1 >= MAX_ADDRESSES) {
    return "full";
  }

  return domain === OWN_DOMAIN ? "available" : readVerdict({ organizationId, slug, tx });
}

/**
 * The address a page gets unless its company picks another: the one they `asked` for before signing
 * in, while they can have it, else one staff gave the page, else its website's short one while
 * that's free, else the whole one it has had since it was made.
 */
export async function suggestAddress({
  asked,
  slug,
  ...owner
}: AddressOwner & { asked: string | null; slug: string }): Promise<string> {
  if (asked && (await checkAddress({ owner, slug: asked, tx: prisma })) === "available") {
    return asked;
  }

  const { domain, organizationId } = owner;
  const { short, whole } = namesOf(domain);

  if (!short || !slug.startsWith(whole.slice(0, SLUG_BASE_LIMIT))) {
    return slug;
  }

  const name = await checkName({ domain, organizationId, proven: true, slug: short, tx: prisma });
  return name === "available" ? short : slug;
}

/**
 * The name a page has until someone proves its website: the whole address, such as `acme-com`.
 * Typing a website proves nothing, so the short one stays free for whoever proves it first.
 */
export async function reserveName({ domain, tx }: { domain: string; tx: TransactionClient }) {
  const whole = domain.replaceAll(".", "-");

  if ((await checkName({ domain, slug: whole, tx })) === "available") {
    return whole;
  }

  const isReadable = !whole.startsWith("xn--") && !skeleton(whole).includes("zoonk");
  return withSuffix(isReadable ? whole : "company");
}
