import "server-only";
import { getSupportedLocaleFromLanguage } from "@zoonk/utils/locale";
import { getLocale } from "next-intl/server";
import { headers } from "next/headers";
import { LOCALE_HEADER } from "./routing";

export async function getAppLocale() {
  return getSupportedLocaleFromLanguage(await getLocale());
}

/**
 * For what has no language in its address, where `getAppLocale` throws: the proxy names the one of the page a
 * Server Action is sent from, and the one asked for at an address no route has.
 */
export async function getRequestLocale() {
  const request = await headers();
  return getSupportedLocaleFromLanguage(request.get(LOCALE_HEADER) ?? "");
}
