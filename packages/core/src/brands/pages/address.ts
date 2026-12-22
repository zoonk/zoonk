import { randomBytes } from "node:crypto";
import { type TransactionClient } from "@zoonk/db";
import { parse } from "tldts";
import { isPublicUrl } from "../../library/sources/_utils/public-url";
import { siteAddress } from "../sites/host";

const RANDOM_SUFFIX_BYTES = 6;
const SLUG_BASE_LIMIT = 45;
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

export async function reserveName({ domain, tx }: { domain: string; tx: TransactionClient }) {
  const [first = ""] = domain.split(".");
  const base = first.startsWith("xn--") || skeleton(first).includes("zoonk") ? "company" : first;
  const qualified = domain.replaceAll(".", "-");

  if ((await checkName({ slug: base, tx })) === "available") {
    return base;
  }

  if ((await checkName({ slug: qualified, tx })) === "available") {
    return qualified;
  }

  return `${base.slice(0, SLUG_BASE_LIMIT)}-${randomBytes(RANDOM_SUFFIX_BYTES).toString("hex")}`;
}
