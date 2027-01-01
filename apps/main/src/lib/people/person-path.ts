import { hasSessionCookie } from "@zoonk/auth/cookies";
import { DEFAULT_LOCALE, SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { type NextRequest } from "next/server";

const PERSON_PATH = new RegExp(
  `^(?:/(?<locale>${SUPPORTED_LOCALES.join("|")}))?/@(?<username>[^/]+)(?<page>/.*)?$`,
  "u",
);

const SHARE_CARD = "/share-card";

/** One's own page (`/page`), before there's a username too: shorter than any username may be. */
export const OWN_PAGE_KEY = "me";

/**
 * `/@name` is two pages. A visitor's is written once and kept for everyone. Whoever has a session
 * gets one that reads what's theirs: their own page to edit, or someone else's with their follow.
 * The cookie only picks which one answers; that page checks the session itself. A rule can't pick
 * it, since a name is the same in any case.
 */
export function getPersonPathname({
  cookies,
  nextUrl,
}: Pick<NextRequest, "cookies" | "nextUrl">): string | null {
  const person = PERSON_PATH.exec(nextUrl.pathname)?.groups;

  if (!person?.username) {
    return null;
  }

  const { locale = DEFAULT_LOCALE, page = "", username } = person;
  const isReader = page !== SHARE_CARD && hasSessionCookie(cookies);
  return `/${locale}/${isReader ? "readers" : "people"}/${username.toLowerCase()}${page}`;
}
