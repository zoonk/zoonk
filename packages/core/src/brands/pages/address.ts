import { randomBytes } from "node:crypto";
import { type TransactionClient, found, prisma, queryRows, sql } from "@zoonk/db";
import { toSlug } from "@zoonk/utils/string";
import { parse } from "tldts";
import { isPublicUrl } from "../../library/sources/_utils/public-url";
import { siteAddress } from "../sites/host";

const RANDOM_SUFFIX_BYTES = 6;
const SLUG_BASE_LIMIT = 45;
/** What a startup puts around its own name to get a free domain: "getacme.com", "acmehq.com". */
const DOMAIN_AFFIX = /^(?:get|try|use|join|the|with|meet)-?|-?(?:app|hq|inc)$/gu;
const MIN_NAME_LENGTH = 3;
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

export async function lockNames(tx: TransactionClient) {
  await queryRows(sql`SELECT pg_advisory_xact_lock(51885, 0)::text`, {}, tx);
}

const SAME_LOOK = sql`replace(replace(translate(o.slug, '01-', 'ol'), 'rn', 'm'), 'vv', 'w')`;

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

/**
 * Whether a company can have a name. `proven` is for someone who shows it's theirs, or staff: names
 * that pages got only from being typed don't count then, since `makeWay` moves them.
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
}): Promise<"reserved" | "taken" | "lookalike" | "available"> {
  const key = skeleton(slug);

  if (
    slug.startsWith("xn--") ||
    !siteAddress(`${slug}.zoonk.app`)?.slug ||
    slug !== siteAddress(`${slug}.zoonk.app`)?.slug ||
    !siteAddress(`${key}.zoonk.app`)?.slug ||
    (key.includes("zoonk") && domain !== OWN_DOMAIN)
  ) {
    return "reserved";
  }

  const [match] = await queryRows(
    sql`
    SELECT o.slug FROM organizations o
    WHERE ${SAME_LOOK} = ${key}
      AND o.id IS DISTINCT FROM ${organizationId ?? null}::uuid
      ${proven ? sql`AND NOT ${givesWayTo(slug)}` : sql``}
    ORDER BY (o.slug = ${slug}) DESC
    LIMIT 1
  `,
    { slug: "pg/text@1" },
    tx,
  );

  if (!match) {
    return "available";
  }

  return match.slug === slug ? "taken" : "lookalike";
}

/**
 * Moves the pages whose typed name is, or looks like, one a company just proved: typing "ac.me"
 * must not keep "acme" from acme.com. Their private links follow them. Returns the pages moved.
 */
export async function makeWay({
  organizationId,
  slug,
  tx,
}: {
  organizationId: string;
  slug: string;
  tx: TransactionClient;
}): Promise<{ id: string; slug: string }[]> {
  const moved = await queryRows(
    sql`
    SELECT o.id, o.slug FROM organizations o
    WHERE ${SAME_LOOK} = ${skeleton(slug)}
      AND o.id <> ${organizationId}::uuid
      AND ${givesWayTo(slug)}
  `,
    { id: "pg/text@1", slug: "pg/text@1" },
    tx,
  );

  await Promise.all(
    moved.map((page) =>
      found(
        tx.orm.public.Organization.where({ id: page.id }).updateAll({
          slug: withSuffix(page.slug),
        }),
      ),
    ),
  );

  return moved;
}

function withSuffix(base: string) {
  return `${base.slice(0, SLUG_BASE_LIMIT)}-${randomBytes(RANDOM_SUFFIX_BYTES).toString("hex")}`;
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
  "use cache: private";

  const { short, whole } = namesOf(company);
  const isKept = slug.startsWith(whole.slice(0, SLUG_BASE_LIMIT));
  const names = isKept ? [...short, slug] : [slug, ...short];

  const options = await Promise.all(
    [...new Set(names)].map(async (option) => ({
      isFree:
        (await checkName({
          domain: company.domain,
          organizationId,
          proven: true,
          slug: option,
          tx: prisma,
        })) === "available",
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

  if ((await checkName({ domain, slug: whole, tx })) === "available") {
    return whole;
  }

  const isReadable = !whole.startsWith("xn--") && !skeleton(whole).includes("zoonk");
  return withSuffix(isReadable ? whole : "company");
}
