import "server-only";
import { getSupportedLocaleFromLanguage } from "@zoonk/utils/locale";
import { hasLocale } from "next-intl";
import { getLocale } from "next-intl/server";
import { headers } from "next/headers";
import { connection } from "next/server";
import { LOCALE_HEADER, routing } from "./routing";

export async function getAppLocale() {
  return getSupportedLocaleFromLanguage(await getLocale());
}

/**
 * For a Server Action, where `getAppLocale` throws: it has no language in its address, but the proxy
 * names the one of the page it's sent from.
 */
export async function getActionLocale() {
  const request = await headers();
  return getSupportedLocaleFromLanguage(request.get(LOCALE_HEADER) ?? "");
}

/** For `global-not-found.tsx`, whose address has no language. No link prefetches it, so its body stays out of the HTML's own prefetch. */
export async function getNotFoundLocale() {
  await connection();
  const request = await headers();
  const requested = request.get(LOCALE_HEADER);
  return hasLocale(routing.locales, requested) ? requested : routing.defaultLocale;
}
