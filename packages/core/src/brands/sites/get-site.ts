import "server-only";
import { createHash } from "node:crypto";
import { prisma } from "@zoonk/db";
import { cacheLife, cacheTag } from "next/cache";
import { headers } from "next/headers";
import { siteAddress } from "./host";
import { requestSiteHost } from "./request";

export function siteHostTag(hostname: string) {
  return `site-host:${createHash("sha256").update(hostname).digest("hex")}`;
}

export function siteTag(organizationId: string) {
  return `site:${organizationId}`;
}

async function lookup(hostname: string) {
  const address = siteAddress(hostname);

  if (!address || address.hostname !== hostname) {
    return null;
  }

  const row = await prisma.organization.findFirst({
    select: {
      brandDomain: { select: { hostname: true, id: true, verifiedAt: true } },
      brandSite: { select: { claimedAt: true, color: true, languages: true, removedAt: true } },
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
  if (!row?.brandSite?.claimedAt || row.brandSite.removedAt) {
    return null;
  }

  const domain = row.brandDomain?.hostname === hostname ? row.brandDomain : null;

  const subscription = await prisma.subscription.findFirst({
    orderBy: { id: "desc" },
    select: { id: true },
    where: {
      endedAt: null,
      provider: "stripe",
      referenceId: row.id,
      status: { in: ["active", "trialing"] },
    },
  });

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

  return {
    client,
    color: row.brandSite.color,
    custom: Boolean(domain),
    hostname,
    languages: row.brandSite.languages,
    logo: row.logo,
    name: row.name,
    organizationId: row.id,
    slug: row.slug,
    subscribed: Boolean(subscription),
  };
}

export async function findLiveSite(hostname: string) {
  return activeSite(hostname, await lookup(hostname));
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

export async function getSite(authority: string) {
  const address = siteAddress(authority);
  return address ? readSite(address.hostname) : null;
}

export async function getRequestSite() {
  "use cache: private";
  const host = requestSiteHost(await headers());
  return host ? getSite(host) : null;
}
