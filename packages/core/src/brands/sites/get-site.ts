import "server-only";
import { createHash } from "node:crypto";
import { brandExplorerSchema } from "@zoonk/ai/tasks/brands/write-brand-explorer";
import { and, listOf, prisma } from "@zoonk/db";
import { cacheLife, cacheTag } from "next/cache";
import { headers } from "next/headers";
import { BRAND_LIST_CACHE_TAG, brandTeamTag, siteTag } from "../../cache/tags";
import { offersLanguage } from "../_utils/offers-language";
import { buildExplorerActivity } from "../pages/explorer-activity";
import { checkBrandPreview } from "../pages/preview";
import { isPublicProblem } from "../problems/_utils/answered-problem";
import { siteAddress } from "./host";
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

  const { slug } = address;

  const row = await prisma.orm.public.Organization.where((company) =>
    slug
      ? company.slug.eq(slug)
      : company.brandDomain.some((domain) =>
          and(domain.hostname.eq(hostname), domain.verifiedAt.isNotNull()),
        ),
  )
    .select("domain", "id", "logo", "name", "slug")
    .include("brandDomain", (domain) => domain.select("hostname", "id", "verifiedAt"))
    .include("brandSite", (site) =>
      site.select("claimedAt", "color", "languages", "removedAt", "siteKind", "state"),
    )
    .first();

  return (
    row && {
      ...row,
      brandSite: row.brandSite && { ...row.brandSite, languages: listOf(row.brandSite.languages) },
    }
  );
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
  if (!site || site.claimed) {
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

  const page = await prisma.orm.public.BrandPage.where({ language, organizationId })
    .where((row) =>
      row.organization.some((company) =>
        company.brandSite.some((site, tools) =>
          and(
            offersLanguage(language)(site, tools),
            site.removedAt.isNull(),
            site.state.eq("ready"),
          ),
        ),
      ),
    )
    .select("createdAt", "example", "explorer", "productLines", "question")
    .first();

  if (!page) {
    return null;
  }

  const { createdAt, explorer, ...words } = page;
  const written = brandExplorerSchema.safeParse(explorer);
  const piece = written.success ? buildExplorerActivity(written.data) : null;

  const starters = await prisma.orm.public.BrandProblem.where({ language, organizationId })
    .where(isPublicProblem)
    .orderBy([
      (brandProblem) => brandProblem.starterPosition.asc({ nulls: "last" }),
      (brandProblem) => brandProblem.publishedAt.desc(),
    ])
    .limit(MAX_STARTERS)
    .select("id", "title")
    .all();

  return {
    ...words,
    /** The thing to play with, or null for a page without one. */
    piece:
      written.success && piece?.ok ? { activity: piece.content, title: written.data.title } : null,
    starters,
    writtenAt: createdAt.toISOString(),
  };
}
