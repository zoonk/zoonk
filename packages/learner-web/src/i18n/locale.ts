import "server-only";
import { getSupportedLocaleFromLanguage } from "@zoonk/utils/locale";
import { getLocale } from "next-intl/server";
import { headers } from "next/headers";
import { LOCALE_HEADER } from "./routing";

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
