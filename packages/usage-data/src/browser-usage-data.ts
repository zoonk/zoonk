import { readCookie, setCookie } from "@zoonk/utils/cookies";
import {
  COUNTRY_COOKIE,
  USAGE_DATA_COOKIE,
  USAGE_DATA_COOKIE_MAX_AGE,
  formatUsageDataCookie,
} from "@zoonk/utils/usage-data";

const COUNTRY_PATH = "/api/country";

const listeners = new Set<() => void>();

/** So what counts visits acts on a new cookie at once. */
function notifyUsageDataChoice(): void {
  listeners.forEach((listener) => listener());
}

export function subscribeToUsageData(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function readUsageDataCookie(): string | null {
  return readCookie(USAGE_DATA_COOKIE);
}

type BrowserUsageData = { choice: string | null; country: string | null };

let browserUsageData: BrowserUsageData = { choice: null, country: null };

/** The same object until a cookie changes, as `useSyncExternalStore` needs. */
export function readBrowserUsageData(): BrowserUsageData {
  const choice = readUsageDataCookie();
  const country = readCookie(COUNTRY_COOKIE);

  if (browserUsageData.choice !== choice || browserUsageData.country !== country) {
    browserUsageData = { choice, country };
  }

  return browserUsageData;
}

let readingCountry = false;

/** Static pages can't set a cookie (the CDN wouldn't keep them), so the browser asks when it has none. */
export function readRequestCountry(): void {
  if (readingCountry) {
    return;
  }

  readingCountry = true;

  void fetch(COUNTRY_PATH, { cache: "no-store" })
    .then(notifyUsageDataChoice)
    // oxlint-disable-next-line zoonk/no-silent-catch -- Without a country the choice is asked as for any country, and the next page load asks again.
    .catch(() => null)
    .finally(() => {
      readingCountry = false;
    });
}

const OUR_DOMAIN = "zoonk.com";

/** The domain every site of ours shares, or null on a company's own, whose cookies stay there. */
function getSharedDomain(hostname: string): string | null {
  return hostname === OUR_DOMAIN || hostname.endsWith(`.${OUR_DOMAIN}`) ? OUR_DOMAIN : null;
}

/** For this site and every other of ours, so a "no" on zoonk.com isn't asked again or ignored on the next one. */
export async function rememberUsageDataChoice(share: boolean): Promise<void> {
  const value = formatUsageDataCookie(share);
  const domain = getSharedDomain(globalThis.location.hostname);
  const options = { maxAge: USAGE_DATA_COOKIE_MAX_AGE };

  await setCookie(USAGE_DATA_COOKIE, value, options);

  if (domain) {
    await setCookie(USAGE_DATA_COOKIE, value, { ...options, domain });
  }

  notifyUsageDataChoice();
}
