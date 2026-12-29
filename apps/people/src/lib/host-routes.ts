import { MAIN_URL, SITE_URL } from "@zoonk/utils/url";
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
const PAGES = String.raw`/:path((?!_next/|_vercel/|robots\.txt$|sitemap\.xml$).+)`;

type Match = Pick<NonNullable<Rewrite>[number], "has" | "missing">;

function toPage({ host, match }: { host: string; match: Match }) {
  return [
    { destination: `/${host}/:path`, source: PAGES, ...match },
    ...Object.entries(CRAWLER_FILES).map(([source, route]) => ({
      destination: `/${host}${route}`,
      source,
      ...match,
    })),
    // Last, since Next.js tries the rules after a match on what it made.
    { destination: `/${host}`, source: "/", ...match },
  ];
}

const isPreview = process.env.VERCEL_ENV === "preview";
const ASKED = { key: "name", type: "query" } as const;

/** A preview has one address, so `?name=` says whose page it shows, until another does. */
function getPreviewRewrites() {
  const value = `(?<name>${NAME})`;

  return isPreview
    ? [
        ...toPage({ host: ":name.zoonk.me", match: { has: [{ ...ASKED, value }] } }),
        ...toPage({
          host: ":name.zoonk.me",
          match: { has: [{ key: PREVIEW_COOKIE, type: "cookie", value }], missing: [ASKED] },
        }),
      ]
    : [];
}

/** @public */
export const isLocal = !process.env.VERCEL_ENV || process.env.VERCEL_ENV === "development";

/** The seeded people's projects show pictures only Main has. Uploaded ones are in the file store. */
function getSeedPictureRewrites() {
  return isLocal ? [{ destination: `${MAIN_URL}/catalog/:path*`, source: "/catalog/:path*" }] : [];
}

/** @public */
export function getHostRewrites(): NonNullable<Rewrite> {
  return [
    ...getSeedPictureRewrites(),
    ...toPage({ host: ":name.zoonk.me", match: { has: [{ type: "host", value: PEOPLE }] } }),
    ...toPage({ host: ":domain", match: { has: [{ type: "host", value: OWN_DOMAIN }] } }),
    ...getPreviewRewrites(),
  ];
}

/** @public */
export function getPreviewHeaders(): Rule<"headers">[] {
  return isPreview
    ? [
        {
          has: [{ ...ASKED, value: `(?<name>${NAME})` }],
          headers: [
            { key: "Set-Cookie", value: `${PREVIEW_COOKIE}=:name; Path=/; Secure; SameSite=Lax` },
          ],
          source: "/:path*",
        },
      ]
    : [];
}

/** @public */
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
