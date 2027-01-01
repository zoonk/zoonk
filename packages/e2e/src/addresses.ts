import { type APIRequestContext, expect } from "@playwright/test";

const TEMPORARY_REDIRECT = 307;

type Visit = { browser: string; cookie?: string; ends: string; path: string };

/** Where an address sends this visitor, or the status and language of the page it opens. */
async function visit(request: APIRequestContext, { browser, cookie, path }: Visit) {
  const response = await request.get(path, {
    headers: { "accept-language": browser, ...(cookie && { cookie }) },
    maxRedirects: 0,
  });

  if (response.status() === TEMPORARY_REDIRECT) {
    const { pathname, search } = new URL(response.headers().location ?? "", "http://x");
    return `to ${pathname}${search}`;
  }

  const html = await response.text();
  return `${response.status()} ${/<html[^>]* lang="(?<lang>[^"]*)"/u.exec(html)?.groups?.lang}`;
}

export async function expectEnds(request: APIRequestContext, visits: Visit[]) {
  const ends = await Promise.all(visits.map((item) => visit(request, item)));

  expect(ends).toStrictEqual(visits.map((item) => item.ends));
}

export const PORTUGUESE = "pt-BR,pt;q=0.9,en-US;q=0.8,en;q=0.7";

/** What the rules every app with languages shares (`page-rules.ts`) do with its `/terms`. */
export const LANGUAGE_VISITS: Visit[] = [
  { browser: PORTUGUESE, ends: "to /pt", path: "/" },
  { browser: "nl-NL,nl;q=0.9,de;q=0.8", ends: "to /de/terms?from=ad", path: "/terms?from=ad" },
  { browser: PORTUGUESE, cookie: "ZOONK_LOCALE=de", ends: "to /de/terms", path: "/terms" },
  { browser: PORTUGUESE, cookie: "ZOONK_LOCALE=en", ends: "200 en", path: "/terms" },
  { browser: "en-US,en;q=0.9,pt;q=0.8", ends: "200 en", path: "/terms" },
  { browser: PORTUGUESE, ends: "200 en", path: "/en/terms" },
  { browser: "de-DE", ends: "200 pt", path: "/pt/terms" },
];

/** And with an address that leads nowhere. */
export const MISSING_VISITS: Visit[] = [
  { browser: "en-US", ends: "404 pt", path: "/pt/nada-por-aqui" },
  { browser: "en-US", ends: "404 en", path: "/nothing-here" },
  { browser: PORTUGUESE, ends: "404 en", path: "/wp-login.php" },
];
