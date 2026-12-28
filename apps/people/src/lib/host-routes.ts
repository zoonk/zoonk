import { SITE_URL } from "@zoonk/utils/url";
import { type NextConfig } from "next";

type Rule<Key extends "headers" | "redirects"> = Awaited<
  ReturnType<NonNullable<NextConfig[Key]>>
>[number];

type Rewrite = Extract<
  Awaited<ReturnType<NonNullable<NextConfig["rewrites"]>>>,
  { beforeFiles?: unknown }
>["beforeFiles"];

/** The app's own address, where the other apps tell it what changed. It's nobody's page. */
const OWN_NAME = "people";

const NAME = "[a-z0-9](?:[a-z0-9-]*[a-z0-9])?";
const PREVIEW_COOKIE = "preview-name";

/**
 * Whose page a request is for, in the routing Vercel does before any server: a visit to a page
 * that's already written runs no code of ours. Each rule matches hosts the others don't, since
 * Next.js applies every rule that matches.
 */
const PEOPLE = String.raw`(?<name>(?!(?:${OWN_NAME}|www)\.)${NAME})\.(?:zoonk\.me|localhost)`;

const OWN_DOMAIN = String.raw`(?<domain>(?!(?:.*\.)?(?:zoonk\.me|zoonk\.dev|vercel\.app|localhost)$)[a-z0-9-]+(?:\.[a-z0-9-]+)+)`;

/** Next.js names its own files by these, so a route per person has another name. */
const CRAWLER_FILES = { "/robots.txt": "/crawler-rules", "/sitemap.xml": "/site-map" };

/** Next.js and Vercel serve the rest themselves. */
const PAGES = String.raw`/:path((?!_next/|_vercel/|fixtures/|robots\.txt$|sitemap\.xml$).+)`;

function toPage({ has, host }: { has: NonNullable<Rewrite>[number]["has"]; host: string }) {
  return [
    { destination: `/${host}/:path`, has, source: PAGES },
    ...Object.entries(CRAWLER_FILES).map(([source, route]) => ({
      destination: `/${host}${route}`,
      has,
      source,
    })),
    // Last, since Next.js tries the rules after a match on what it made.
    { destination: `/${host}`, has, source: "/" },
  ];
}

const isPreview = process.env.VERCEL_ENV === "preview";

/** A preview has one address, so `?name=` says whose page it shows, until another does. */
function getPreviewRewrites() {
  return isPreview
    ? toPage({
        has: [{ key: PREVIEW_COOKIE, type: "cookie", value: `(?<name>${NAME})` }],
        host: ":name.zoonk.me",
      })
    : [];
}

export function getHostRewrites(): NonNullable<Rewrite> {
  return [
    ...toPage({ has: [{ type: "host", value: PEOPLE }], host: ":name.zoonk.me" }),
    ...toPage({ has: [{ type: "host", value: OWN_DOMAIN }], host: ":domain" }),
    ...getPreviewRewrites(),
  ];
}

export function getPreviewHeaders(): Rule<"headers">[] {
  return isPreview
    ? [
        {
          has: [{ key: "name", type: "query", value: `(?<name>${NAME})` }],
          headers: [
            { key: "Set-Cookie", value: `${PREVIEW_COOKIE}=:name; Path=/; Secure; SameSite=Lax` },
          ],
          source: "/:path*",
        },
      ]
    : [];
}

export function getHostRedirects(): Rule<"redirects">[] {
  return [
    {
      destination: SITE_URL,
      has: [{ type: "host", value: String.raw`(?:www\.)?zoonk\.me` }],
      permanent: true,
      source: "/:path*",
    },
  ];
}
