import {
  getUsageDataChoice,
  parseUsageDataCookie,
  resolveUsageDataSharing,
} from "@zoonk/utils/usage-data";
import { useEffect, useSyncExternalStore } from "react";
import {
  readBrowserUsageData,
  readRequestCountry,
  subscribeToUsageData,
} from "./browser-usage-data";

/**
 * true shares, false doesn't, null asks (the notice), undefined waits for the country, which the
 * browser reads only while nobody has chosen. Nothing is counted on a guess.
 */
export function useUsageDataSharing(account: boolean | null = null): boolean | null | undefined {
  // Null during the server's render and hydration, which know neither cookie.
  const browser = useSyncExternalStore(subscribeToUsageData, readBrowserUsageData, () => null);

  const choice = browser
    ? getUsageDataChoice({ account, browser: parseUsageDataCookie(browser.choice) })
    : null;

  const countryNeeded = browser !== null && choice === null && !browser.country;

  useEffect(() => {
    if (countryNeeded) {
      readRequestCountry();
    }
  }, [countryNeeded]);

  if (!browser || countryNeeded) {
    return undefined;
  }

  return resolveUsageDataSharing({ choice, country: browser.country });
}
