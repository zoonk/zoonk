import "server-only";
import { db, getAddressWhere } from "@zoonk/db";
import { cacheLife, cacheTag } from "next/cache";
import { headers } from "next/headers";
import { BRAND_LIST_CACHE_TAG, brandTeamTag, siteHostTag, siteTag } from "../../cache/tags";
import { checkBrandPreview } from "../pages/preview";
import { siteAddress } from "./host";
import { isPrivateSite } from "./private-site";
import { PREVIEW_COOKIE, PREVIEW_HEADER, requestSiteHost } from "./request";
import { findBrandSubscription } from "./subscription";

/** What a write to a company's page expires: its own reads and the list of brands that shows it. */
export function sitePageTags(organizationId: string) {
  return [siteTag(organizationId), brandTeamTag(organizationId), BRAND_LIST_CACHE_TAG];
}

async function lookup(hostname: string) {
  const address = siteAddress(hostname);

  if (!address || address.hostname !== hostname) {
    return null;
  }

  const row = await db.query.organizations.findFirst({
    columns: { domain: true, id: true, logo: true, name: true, slug: true },
    where: address.slug
      ? getAddressWhere(address.slug)
      : { brandDomain: { hostname, verifiedAt: { isNotNull: true } } },
    with: {
      brandDomain: { columns: { hostname: true, id: true, verifiedAt: true } },
      brandSite: {
        columns: { claimedAt: true, color: true, languages: true, removedAt: true, state: true },
      },
    },
  });

  return row ?? null;
}

type SiteRow = NonNullable<Awaited<ReturnType<typeof lookup>>>;

async function activeSite(hostname: string, row: SiteRow | null) {
  if (!row?.brandSite || row.brandSite.removedAt) {
    return null;
  }

  const domain = row.brandDomain?.hostname === hostname ? row.brandDomain : null;

  const subscription = await findBrandSubscription({ organizationId: row.id });

  if (domain && (!domain.verifiedAt || !subscription)) {
    return null;
  }

  const client =
    domain?.verifiedAt && subscription
      ? {
          domainId: domain.id,
          hostname,
          organizationId: row.id,
          subscriptionId: subscription.id,
          verifiedAt: domain.verifiedAt,
        }
      : null;

  const ownDomain = subscription && row.brandDomain?.verifiedAt ? row.brandDomain.hostname : null;

  return {
    /** The address search engines and shared links use: its own domain, once it has one. */
    canonicalHost: ownDomain ?? `${row.slug}.zoonk.app`,
    claimed: Boolean(row.brandSite.claimedAt),
    client,
    color: row.brandSite.color,
    custom: Boolean(domain),
    hostname,
    languages: row.brandSite.languages,
    logo: row.logo,
    name: row.name,
    organizationId: row.id,
    slug: row.slug,
    state: row.brandSite.state,
    subscribed: Boolean(subscription),
    /** The company's own website, such as `acme.com`. */
    website: row.domain,
  };
}

type Site = Awaited<ReturnType<typeof activeSite>>;

export type LiveSite = NonNullable<Site>;

async function visible(site: Site, request?: Headers) {
  if (!site || isPrivateSite(site)) {
    return null;
  }

  if (site.claimed) {
    return site;
  }

  const prefix = `${PREVIEW_COOKIE}=`;

  const previewKey =
    request?.get(PREVIEW_HEADER) ??
    request
      ?.get("cookie")
      ?.split(";")
      .map((part) => part.trim())
      .find((part) => part.startsWith(prefix))
      ?.slice(prefix.length);

  return previewKey && !site.custom && (await checkBrandPreview({ previewKey, slug: site.slug }))
    ? site
    : null;
}

export async function findLiveSite(hostname: string, request?: Headers) {
  return visible(await activeSite(hostname, await lookup(hostname)), request);
}

/**
 * A team works at its zoonk.app address, so before it goes live its own domain answers nobody: a
 * login there only says who someone is, never that they're on the team.
 */
async function forTeam(site: Site, request?: Headers) {
  return site && isPrivateSite(site) && !site.custom ? site : visible(site, request);
}

/**
 * The same, with a company that hasn't gone live yet too, for the team's own screens and their
 * sign-in. Whoever calls it checks that the person is on the team before showing what's inside.
 */
export async function findTeamSite(hostname: string, request?: Headers) {
  return forTeam(await activeSite(hostname, await lookup(hostname)), request);
}

/** A team signs in before its company goes live too. What they see after it checks who they are. */
export async function getSignInSite() {
  const request = await headers();
  const host = requestSiteHost(request);
  return host ? findTeamSite(host, request) : null;
}

async function readSite(hostname: string) {
  "use cache";
  cacheLife("catalog");
  cacheTag(siteHostTag(hostname));
  const row = await lookup(hostname);

  if (row) {
    cacheTag(siteTag(row.id));
  }

  return activeSite(hostname, row);
}

export async function getSite(authority: string, request?: Headers) {
  const address = siteAddress(authority);
  return address ? visible(await readSite(address.hostname), request) : null;
}

export async function getRequestSite() {
  "use cache: private";
  const request = await headers();
  const host = requestSiteHost(request);
  return host ? getSite(host, request) : null;
}

/** `findTeamSite` for the request's own host, from the cached read. */
export async function getRequestTeamSite() {
  "use cache: private";
  const request = await headers();
  const address = siteAddress(requestSiteHost(request) ?? "");
  return forTeam(address ? await readSite(address.hostname) : null, request);
}

export async function getSitePage({
  organizationId,
  language,
}: {
  organizationId: string;
  language: string;
}) {
  "use cache";
  cacheLife("catalog");
  cacheTag(siteTag(organizationId));

  const page = await db.query.brandPages.findFirst({
    columns: { createdAt: true, example: true, line: true, productLines: true },
    where: {
      language,
      organization: {
        brandSite: {
          languages: { arrayContains: [language] },
          removedAt: { isNull: true },
          state: { in: ["draft", "ready"] },
        },
      },
      organizationId,
    },
  });

  if (!page) {
    return null;
  }

  const { createdAt, ...words } = page;

  return { ...words, writtenAt: createdAt.toISOString() };
}
