import "server-only";
import { type PersonAt, findPersonAt } from "@zoonk/core/people/public/find-person-at";
import {
  DEFAULT_LOCALE,
  type SupportedLocale,
  getSupportedLocaleFromLanguage,
  isValidLocale,
} from "@zoonk/utils/locale";
import { cacheLife } from "next/cache";
import { address as getHost, lang } from "next/root-params";
import { UNLISTED_ADDRESS } from "./unlisted";

/** A page's copy is kept until a write says it changed, and checked again every 15 minutes in case nobody did. */
async function readAddress(host: string): Promise<PersonAt | null> {
  "use cache";

  cacheLife("page");

  // What the build writes, which has no database to ask on every machine.
  return host === UNLISTED_ADDRESS ? null : findPersonAt(host);
}

async function readOwner(): Promise<PersonAt | null> {
  const host = await getHost();
  return host ? readAddress(host) : null;
}

/** What the words around the person's are in: the visitor's language, or the one they published in. */
export async function readLanguage(): Promise<SupportedLocale> {
  const asked = await lang();

  if (asked && isValidLocale(asked)) {
    return asked;
  }

  const found = await readOwner();

  return getSupportedLocaleFromLanguage(
    found?.status === "here" ? found.person.language : DEFAULT_LOCALE,
  );
}

/** The address this request is for. Its person's `language` is the one this page is in. */
export async function readThisAddress(): Promise<PersonAt | null> {
  const found = await readOwner();

  return found?.status === "here"
    ? { ...found, person: { ...found.person, language: await readLanguage() } }
    : found;
}

/** For a file about somebody, such as their sitemap. */
export async function readPersonAt(host: string) {
  const found = await readAddress(host);
  return found?.status === "here" ? found.person : null;
}
