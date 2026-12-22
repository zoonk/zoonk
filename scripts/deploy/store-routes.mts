import { type Platform } from "./store-builds.mts";
import { type Files, readOne } from "./store-git.mts";

/** Where each app's pages are, and what its framework strips from an address before it finds one. */
const APPS = [
  { config: "apps/main/next.config.ts", folder: "apps/main/src/app/", host: "www.zoonk.com" },
  { config: "apps/api/next.config.ts", folder: "apps/api/src/app/", host: "api.zoonk.com" },
];

/** The phone reads these itself: they send shared links, and Apple sign-in on Android, to the app. */
const LINK_FILES: Record<Platform, string> = {
  android: "/.well-known/assetlinks.json",
  ios: "/.well-known/apple-app-site-association",
};

const ANY = "*";

type Route = string[];

function toRoute(address: string): Route {
  return address.split("/").filter(Boolean);
}

/** `[lang]/(app)/plan/[subject]/page.tsx` answers `/plan/…` in any language. The contract covers `/v1`. */
function pageRoutes(paths: string[], folder: string): Route[] {
  return paths
    .filter((path) => path.startsWith(folder) && /\/(?:page|route)\.\w+$/u.test(path))
    .map((path) => toRoute(path.slice(folder.length)).slice(0, -1))
    .filter(([first]) => first !== "v1")
    .map((route) => route.filter((part) => part !== "[lang]" && !/^\(.*\)$/u.test(part)));
}

/** A moved page still answers its old address when the config redirects it. */
function redirectRoutes(config: string): Route[] {
  const redirects = config
    .replaceAll(`\${prefix}`, "")
    .matchAll(/\{[^{}]*\bdestination:[^{}]*\bsource: ["`](?<source>[^"`]+)["`]/gu);

  return [...redirects].map((match) =>
    toRoute(match.groups?.source ?? "").map((part) => {
      if (!part.includes(":")) {
        return part;
      }

      return part.endsWith("*") ? "[...rest]" : "[part]";
    }),
  );
}

function answers(route: Route, address: Route): boolean {
  const rest = route.findIndex((part) => /^\[+\.\.\./u.test(part));
  const fixed = rest === -1 ? route : route.slice(0, rest);

  return (
    (rest === -1 ? address.length === route.length : address.length >= rest) &&
    fixed.every((part, index) => part.startsWith("[") || part === address[index])
  );
}

/**
 * The addresses an app's source spells out, with `*` where it fills something in: `"/map/$slug"` or
 * `"https://www.zoonk.com/m/\(code)"`. Most strings that look like one aren't, and no route answers those.
 */
export function addressesIn(source: string): string[] {
  const texts = source
    .replaceAll(/\\\((?:[^()\n]|\([^()\n]*\))*\)/gu, ANY)
    .replaceAll(/\$\{[^{}\n]*\}|\$\w+/gu, ANY)
    .matchAll(/"(?:https:\/\/(?:www\.)?zoonk\.com)?(?<address>\/[^"\s?#]*)[^"\n]*"/gu);

  return [...new Set([...texts].map((match) => match.groups?.address ?? ""))];
}

/** With and without a first part that names the language. */
function readings(address: string): Route[] {
  const route = toRoute(address).map((part) => (part.includes(ANY) ? ANY : part));
  const [first = ""] = route;
  return first === ANY || /^[a-z]{2}$/u.test(first) ? [route, route.slice(1)] : [route];
}

export type WebRoutes = { host: string; routes: Route[] }[];

export async function readWebRoutes(files: Files): Promise<WebRoutes> {
  const found = await files.list(APPS.map(({ folder }) => folder));
  const paths = found.map(({ path }) => path);

  return Promise.all(
    APPS.map(async ({ config, folder, host }) => ({
      host,
      routes: [
        ...pageRoutes(paths, folder),
        ...redirectRoutes((await readOne(files, config)) ?? ""),
      ],
    })),
  );
}

export function losesRoutes({ current, released }: { current: WebRoutes; released: WebRoutes }) {
  return released.some(({ routes }, index) => {
    const left = new Set(current[index]?.routes.map((route) => route.join("/")));
    return routes.some((route) => !left.has(route.join("/")));
  });
}

/** The addresses in a build's source that a page answered in its release and none answers in `current`. */
export function lostAddresses({
  current,
  platform,
  released,
  source,
}: {
  current: WebRoutes;
  platform: Platform;
  released: WebRoutes;
  source: string;
}): string[] {
  const opened = [LINK_FILES[platform], ...addressesIn(source)];

  const lost = released.flatMap(({ host, routes }, index) =>
    opened.flatMap((address) => {
      const answered = readings(address).find((reading) =>
        routes.some((route) => answers(route, reading)),
      );

      return !answered || current[index]?.routes.some((route) => answers(route, answered))
        ? []
        : [`${host}/${answered.join("/")}`];
    }),
  );

  return [...new Set(lost)];
}
