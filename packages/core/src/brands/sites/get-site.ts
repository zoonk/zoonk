import "server-only";
import { createHash } from "node:crypto";
import { brandExplorerSchema } from "@zoonk/ai/tasks/brands/write-brand-explorer";
import { prisma } from "@zoonk/db";
import { cacheLife, cacheTag } from "next/cache";
import { headers } from "next/headers";
import { BRAND_LIST_CACHE_TAG, brandTeamTag, siteTag } from "../../cache/tags";
import { buildExplorerActivity } from "../pages/explorer-activity";
import { checkBrandPreview } from "../pages/preview";
import { PUBLIC_PROBLEM } from "../problems/_utils/answered-problem";
import { siteAddress } from "./host";
import { isPrivateSite } from "./private-site";
import { PREVIEW_COOKIE, PREVIEW_HEADER, requestSiteHost } from "./request";
import { findBrandSubscription } from "./subscription";

export function siteHostTag(hostname: string) {
  return `site-host:${createHash("sha256").update(hostname).digest("hex")}`;
}

/** What a write to a company's page expires: its own reads and the list of brands that shows it. */
export function sitePageTags(organizationId: string) {
  return [siteTag(organizationId), brandTeamTag(organizationId), BRAND_LIST_CACHE_TAG];
}

async function lookup(hostname: string) {
  const address = siteAddress(hostname);

  if (!address || address.hostname !== hostname) {
    return null;
  }

  const row = await prisma.organization.findFirst({
    select: {
      brandDomain: { select: { hostname: true, id: true, verifiedAt: true } },
      brandSite: {
        select: {
          claimedAt: true,
          color: true,
          languages: true,
          removedAt: true,
          siteKind: true,
          state: true,
        },
      },
      domain: true,
      id: true,
      logo: true,
      name: true,
      slug: true,
    },
    where: address.slug
      ? { slug: address.slug }
      : { brandDomain: { hostname, verifiedAt: { not: null } } },
  });

  return row;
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
    /** The website was read, while the page is still being written from it. */
    siteRead: Boolean(row.brandSite.siteKind),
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

/** The page's own suggestions, then what the team added last. A product's page has them all. */
const MAX_STARTERS = 8;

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

  const page = await prisma.brandPage.findUnique({
    select: { createdAt: true, example: true, explorer: true, productLines: true, question: true },
    where: {
      organization: {
        brandSite: { languages: { has: language }, removedAt: null, state: "ready" },
      },
      organizationLanguage: { language, organizationId },
    },
  });

  if (!page) {
    return null;
  }

  const { createdAt, explorer, ...words } = page;
  const written = brandExplorerSchema.safeParse(explorer);
  const piece = written.success ? buildExplorerActivity(written.data) : null;

  const starters = await prisma.brandProblem.findMany({
    orderBy: [{ starterPosition: { nulls: "last", sort: "asc" } }, { publishedAt: "desc" }],
    select: { id: true, title: true },
    take: MAX_STARTERS,
    where: { ...PUBLIC_PROBLEM, language, organizationId },
  });

  return {
    ...words,
    /** The thing to play with, or null for a page without one. */
    piece:
      written.success && piece?.ok ? { activity: piece.content, title: written.data.title } : null,
    starters,
    writtenAt: createdAt.toISOString(),
  };
}
