import { safeAsync } from "@zoonk/utils/error";
import { getActAddress } from "../src/requirements/pages/eur-lex";
import { lawCards } from "../src/requirements/requirements";

const REQUEST_TIMEOUT_MS = 60_000;

const OK = 200;
const ACCEPTED = 202;
const FORBIDDEN = 403;

/** What a site answers when it wants a person: the page may be there, and a script can't tell. */
const WANTS_A_PERSON: ReadonlySet<number | undefined> = new Set([ACCEPTED, FORBIDDEN]);

function getSite(url: string) {
  return new URL(url).hostname.replace(/^www\./u, "");
}

/** A site that sends scripts elsewhere, such as to a captcha, hasn't shown the page. */
async function requestPage(url: string) {
  const { data: response, error } = await safeAsync(() =>
    fetch(url, { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) }),
  );

  await response?.body?.cancel();

  const isAnotherSite = response?.redirected === true && getSite(response.url) !== getSite(url);

  return { error, status: isAnotherSite ? FORBIDDEN : response?.status };
}

/** It asks as what it is. A site that wants a person gets one. */
async function openPage(url: string) {
  const { error, status } = await requestPage(getActAddress(url) ?? url);

  if (status === OK) {
    return { answered: true, status: String(OK), url };
  }

  return WANTS_A_PERSON.has(status)
    ? { answered: true, status: "open it in a browser", url }
    : { answered: false, status: error?.message ?? status, url };
}

/** All at once, governments drop most of the connections. */
const PAGES_AT_ONCE = 12;

const urls = [...new Set(lawCards.flatMap(({ texts }) => texts.map(({ url }) => url)))];
const waiting = urls.values();

const pages = (
  await Promise.all(
    Array.from({ length: PAGES_AT_ONCE }, () =>
      Array.fromAsync(waiting, async (url) => openPage(url)),
    ),
  )
).flat();

for (const { status, url } of pages) {
  process.stdout.write(`${status} ${url}\n`);
}

process.exitCode = pages.every(({ answered }) => answered) ? 0 : 1;
