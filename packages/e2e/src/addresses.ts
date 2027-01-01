import { type APIRequestContext, expect } from "@playwright/test";

const TEMPORARY_REDIRECT = 307;

type Visit = { browser: string; cookie?: string; country?: string; ends: string; path: string };

/** Where an address sends this visitor, or the status and language of the page it opens. */
async function visit(request: APIRequestContext, { browser, cookie, country, path }: Visit) {
  const response = await request.get(path, {
    headers: {
      "accept-language": browser,
      ...(cookie && { cookie }),
      ...(country && { "x-vercel-ip-country": country }),
    },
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
