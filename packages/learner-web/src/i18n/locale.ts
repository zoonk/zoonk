import "server-only";
import { getSupportedLocaleFromLanguage } from "@zoonk/utils/locale";
import { getLocale } from "next-intl/server";
import { headers } from "next/headers";
import { LOCALE_HEADER } from "./routing";

export async function getAppLocale() {
  return getSupportedLocaleFromLanguage(await getLocale());
}

/**
 * For what has no language in its address, in an app whose proxy names one: a Server Action, where
 * `getAppLocale` throws, and the page for a missing address.
 */
export async function getProxyLocale() {
  const request = await headers();
  return getSupportedLocaleFromLanguage(request.get(LOCALE_HEADER) ?? "");
}
