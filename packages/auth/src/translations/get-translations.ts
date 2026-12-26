import { LOCALE_COOKIE } from "@zoonk/utils/locale";
import { getLocaleFromRequest } from "@zoonk/utils/locale-request";
import { cookies, headers } from "next/headers.js";
import type englishWords from "./en.json";

type English = typeof englishWords;

/** What a school's emails say. Every language has all of it, or it doesn't compile. */
type SchoolEmails = Pick<English, Extract<keyof English, `school${string}`>>;

const translations = {
  de: () => import("./de.json").then((module) => module.default),
  en: () => import("./en.json").then((module) => module.default),
  es: () => import("./es.json").then((module) => module.default),
  fr: () => import("./fr.json").then((module) => module.default),
  it: () => import("./it.json").then((module) => module.default),
  ja: () => import("./ja.json").then((module) => module.default),
  ko: () => import("./ko.json").then((module) => module.default),
  pl: () => import("./pl.json").then((module) => module.default),
  pt: () => import("./pt.json").then((module) => module.default),
  tr: () => import("./tr.json").then((module) => module.default),
};

type TranslatedLocale = keyof typeof translations;

export function isTranslatedLocale(locale: string): locale is TranslatedLocale {
  return Object.hasOwn(translations, locale);
}

/** A string a language doesn't have yet reads in English. */
export async function getTranslation(locale: string) {
  const [english, localized]: [English, SchoolEmails] = await Promise.all([
    translations.en(),
    translations[isTranslatedLocale(locale) ? locale : "en"](),
  ]);

  return { ...english, ...localized };
}

export async function getRequestLocale(): Promise<string> {
  const [cookieStore, headerStore] = await Promise.all([cookies(), headers()]);

  return getLocaleFromRequest({
    acceptLanguage: headerStore.get("accept-language"),
    cookieLocale: cookieStore.get(LOCALE_COOKIE)?.value,
  });
}

export async function getRequestTranslation() {
  return getTranslation(await getRequestLocale());
}
